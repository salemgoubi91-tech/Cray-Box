import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DataModel } from '../scene-format/datamodel';
import { deserializePlace, serializePlace } from '../scene-format/serializer';
import { PartNode, SpawnLocationNode } from '../scene-format/schema';
import { log } from '../shared/logger';
import { Vec3 } from '../shared/math';
import { ProceduralAudio } from './audio';
import { parseGlbAccessory } from './avatar/accessories';
import { ModularAvatar } from './avatar/modularRig';
import { AvatarAttachmentSlot, AvatarConfig } from './avatar/schema';
import { computeAvatarCameraFraming, CameraFraming } from './cameraFraming';
import { isMobileRenderProfile } from './deviceProfile';
import {
  clampOrbitPitch,
  computeCameraRelativeMove,
  computeTargetFacingYaw,
  DEFAULT_MOVEMENT_CONFIG,
  MoveInputState,
  shortestAngleDelta,
  stepJumpVertical,
} from './movement';
import { ensureRapierInitialized, PhysicsWorld } from './physicsWorld';
import { RemotePlayerVisual } from './multiplayer/remotePlayerVisual';
import { AppRunState, useClientStore } from './store';
import { buildPartMaterial, createProceduralTextureSet, ProceduralTextureSet } from './textures';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSkyDome(topHex: string, horizonHex: string, bottomHex: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(260, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      bottomColor: { value: new THREE.Color(bottomHex) },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.6));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createPartGeometry(part: PartNode): THREE.BufferGeometry {
  switch (part.shape) {
    case 'sphere':
      return new THREE.SphereGeometry(part.size.x / 2, 20, 14);
    case 'cylinder':
      return new THREE.CylinderGeometry(part.size.x / 2, part.size.z / 2, part.size.y, 18);
    case 'wedge': {
      const shape = new THREE.Shape();
      shape.moveTo(-part.size.z / 2, -part.size.y / 2);
      shape.lineTo(part.size.z / 2, -part.size.y / 2);
      shape.lineTo(-part.size.z / 2, part.size.y / 2);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: part.size.x,
        bevelEnabled: false,
      });
      geo.translate(0, 0, -part.size.x / 2);
      geo.rotateY(Math.PI / 2);
      return geo;
    }
    case 'box':
    default:
      return new THREE.BoxGeometry(part.size.x, part.size.y, part.size.z);
  }
}

export class WorldEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly textures: ProceduralTextureSet;
  private readonly audio: ProceduralAudio;
  private readonly worldGroup: THREE.Group;
  private readonly character: ModularAvatar;
  private readonly contactShadowMesh: THREE.Mesh;

  private model: DataModel;
  private physics: PhysicsWorld | null = null;
  private meshByPartId = new Map<string, THREE.Object3D>();
  private propShadowByPartId = new Map<string, THREE.Mesh>();
  private remoteVisuals = new Map<string, RemotePlayerVisual>();
  private pingMarkers: Array<{ mesh: THREE.Mesh; ttl: number }> = [];
  private disposableResources: Array<{ dispose: () => void }> = [];
  private static readonly FIXED_DT = 1 / 60;
  private mpAccumDt = 0;
  private mpAccumDx = 0;
  private mpAccumDz = 0;
  private mpLatchedJump = false;
  private mpLastRunning = false;
  private onLocalInputSample:
    | ((sample: {
        moveX: number;
        moveZ: number;
        yaw: number;
        jump: boolean;
        running: boolean;
        dt: number;
        claimedPos: Vec3;
      }) => void)
    | null = null;

  private spawnPosition: Vec3 = { x: 0, y: 0.5, z: 10 };
  private spawnFacingYaw = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsed = 0;
  private hudThrottleTimer = 0;

  // Input state
  private readonly input: MoveInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jumpHeld: false,
    touchX: 0,
    touchY: 0,
  };
  private jumpJustPressed = false;
  private jumpJustReleased = false;

  // Vertical jump state
  private jumpState = {
    verticalVelocity: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    grounded: true,
  };
  private wasGrounded = true;
  private airVisualTimer = 0;
  private jumpedThisFrame = false;
  private stepSmoothOffsetY = 0;

  // Character & Camera state
  private currCharPos: Vec3 = { x: 0, y: 0.5, z: 10 };
  private renderCharPos: Vec3 = { x: 0, y: 0.5, z: 10 };
  private lastMoveVec: { x: number; z: number } = { x: 0, z: 0 };
  private characterYaw = 0;
  private orbitYaw = 0;
  private orbitPitch = 0.26;
  private orbitDistance = 7.35;
  private smoothCamPullDist = 7.35;
  private smoothCamPos = new THREE.Vector3(0, 3.2, 17);
  private smoothLookAt = new THREE.Vector3(0, 1.155, 10);
  private editorCamBlend = 0;
  private lastFramedAvatarHeight = 1.75;

  // Pointer drag state (orbit camera on desktop & touch fallback)
  private draggingOrbit = false;
  private activeOrbitPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Scratch vectors (zero GC in loop)
  private readonly _tmpCamTarget = new THREE.Vector3();
  private readonly _tmpDesiredCam = new THREE.Vector3();
  private readonly _tmpRayDir = new THREE.Vector3();
  private readonly _tmpVec = new THREE.Vector3();

  private readonly resizeObserver: ResizeObserver;
  private storeUnsub: (() => void) | null = null;
  private lastState: AppRunState = 'loading';
  private shiftLock = false;
  private lastEditorOpen = false;
  private savedPlayOrbitYaw = 0;
  private savedPlayOrbitPitch = 0.26;
  private savedPlayOrbitDistance = 7.35;

  private readonly isPlaytest: boolean;
  private readonly autostartMode: boolean;
  private readonly isMobileQuality: boolean;

  constructor(
    container: HTMLElement,
    initialModel: DataModel,
    options?: { playtest?: boolean; autostart?: boolean },
  ) {
    this.container = container;
    this.model = initialModel;
    this.isPlaytest = options?.playtest === true;
    this.autostartMode = options?.autostart === true;
    this.isMobileQuality = isMobileRenderProfile();
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new ProceduralAudio();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && !this.isMobileQuality,
        powerPreference: this.isMobileQuality ? 'default' : 'high-performance',
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `تعذر تهيئة الرسوميات ثلاثية الأبعاد (WebGL) على هذا المتصفح أو الجهاز. (${detail})`,
      );
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = initialModel.environment.exposure;
    const maxDpr = this.isSoftwareGl ? 1 : this.isMobileQuality ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobileQuality
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'craybox-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 420);

    // Studio RoomEnvironment reflections (mandatory for crisp PBR on metals & glass)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.textures = createProceduralTextureSet(this.renderer.capabilities.getMaxAnisotropy());
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'LoadedPlaceRoot';
    this.scene.add(this.worldGroup);

    // Modular Stage 2 avatar (R6 / R15)
    this.character = new ModularAvatar(useClientStore.getState().avatar);
    this.scene.add(this.character.root);
    useClientStore
      .getState()
      .setAvatarRuntimeInfo(
        this.character.getBodyPartNames().length,
        this.character.getAnimationState(),
      );

    // Contact shadow disc under character
    const shadowGeo = new THREE.CircleGeometry(0.95, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadowMesh.position.y = 0.02;
    this.scene.add(this.contactShadowMesh);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();

    this.bindEvents();
    this.storeUnsub = useClientStore.subscribe((state) => {
      this.audio.muted = state.muted;
      this.shiftLock = state.shiftLock;

      if (state.showAvatarEditor !== this.lastEditorOpen) {
        this.lastEditorOpen = state.showAvatarEditor;
        const framing = this.getCameraFraming();
        if (state.showAvatarEditor) {
          this.savedPlayOrbitYaw = this.orbitYaw;
          this.savedPlayOrbitPitch = this.orbitPitch;
          this.savedPlayOrbitDistance = this.orbitDistance;
          // Swing camera cleanly to a 3/4 front view of the avatar's -Z face
          this.orbitYaw = this.characterYaw + Math.PI - 0.24;
          this.orbitPitch = 0.14;
          this.orbitDistance = framing.editorDistance;
          this.clearHeldInputs();
        } else {
          this.orbitYaw = this.savedPlayOrbitYaw;
          this.orbitPitch = this.savedPlayOrbitPitch;
          this.orbitDistance = Math.max(
            framing.minDistance,
            Math.min(framing.maxDistance, this.savedPlayOrbitDistance),
          );
        }
      }

      if (!this.isPlaytest && state.appState !== this.lastState) {
        this.lastState = state.appState;
        document.body.dataset.state = state.appState;
        if (state.appState === 'playing') {
          this.clearHeldInputs();
          this.snapCameraNearCharacter();
        } else {
          this.exitPointerLockSafe();
          this.clearHeldInputs();
        }
      }
    });
  }

  public async init(): Promise<void> {
    try {
      await ensureRapierInitialized();
      if (this.disposed) return;

      this.mountDataModel(this.model);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      const autostart =
        this.autostartMode ||
        (typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('autostart') === '1');

      const initialRunState: AppRunState = this.isPlaytest || autostart ? 'playing' : 'title';
      this.lastState = initialRunState;
      if (!this.isPlaytest) {
        document.body.dataset.state = initialRunState;
        useClientStore.getState().setAppState(initialRunState);
        if (initialRunState === 'playing') {
          this.snapCameraNearCharacter();
        }
      }

      this.lastTimeMs = performance.now();
      this.tick();
      log('info', 'engine', 'Cray Box WorldEngine started', {
        softwareGl: this.isSoftwareGl,
        nodes: this.model.size,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to initialize 3D engine';
      log('error', 'engine', 'Initialization failed', { error: msg });
      useClientStore.getState().setError(msg);
    }
  }

  private clearWorld(): void {
    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }
    this.meshByPartId.clear();
    this.propShadowByPartId.clear();
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    for (const r of this.disposableResources) {
      r.dispose();
    }
    this.disposableResources = [];
  }

  private mountDataModel(model: DataModel): void {
    this.clearWorld();
    this.model = model;

    // Environment sky dome & matching fog
    const env = model.environment;
    this.scene.background = new THREE.Color(env.skyHorizonColor);
    this.scene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    this.renderer.toneMappingExposure = env.exposure;

    const sky = createSkyDome(env.skyTopColor, env.skyHorizonColor, env.skyBottomColor);
    this.worldGroup.add(sky);
    this.disposableResources.push(sky.geometry, sky.material as THREE.Material);

    // Subtle procedural floating clouds (non-colliding atmosphere)
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.88,
    });
    const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    this.disposableResources.push(cloudMat, cloudGeo);
    const cloudCoords: Array<[number, number, number, number]> = [
      [-38, 36, -52, 1.3],
      [26, 40, -64, 1.5],
      [52, 34, -22, 1.1],
      [-55, 38, 10, 1.2],
      [14, 42, 45, 1.0],
    ];
    for (const [cx, cy, cz, s] of cloudCoords) {
      const puffGroup = new THREE.Group();
      puffGroup.position.set(cx, cy, cz);
      const main = new THREE.Mesh(cloudGeo, cloudMat);
      main.scale.set(14 * s, 2.8 * s, 7 * s);
      const sideA = new THREE.Mesh(cloudGeo, cloudMat);
      sideA.scale.set(7 * s, 2.4 * s, 5.5 * s);
      sideA.position.set(-4 * s, 1.5 * s, 0.5 * s);
      const sideB = new THREE.Mesh(cloudGeo, cloudMat);
      sideB.scale.set(6 * s, 2.0 * s, 5 * s);
      sideB.position.set(4.2 * s, 1.1 * s, -0.4 * s);
      puffGroup.add(main, sideA, sideB);
      this.worldGroup.add(puffGroup);
    }

    // Determine SpawnLocation
    const spawns = model.getSpawnLocations().filter((s) => s.enabled);
    const primarySpawn: SpawnLocationNode | undefined = spawns[0];
    if (primarySpawn) {
      this.spawnPosition = {
        x: primarySpawn.position.x,
        y: primarySpawn.position.y + primarySpawn.size.y / 2 + 0.08,
        z: primarySpawn.position.z,
      };
      this.spawnFacingYaw = primarySpawn.facingYaw;
    } else {
      this.spawnPosition = { x: 0, y: 1.5, z: 0 };
      this.spawnFacingYaw = 0;
    }

    // Build Three.js lights from DataModel Light nodes
    for (const lightNode of model.getLights()) {
      if (!lightNode.enabled) continue;
      if (lightNode.lightType === 'directional') {
        const sun = new THREE.DirectionalLight(lightNode.color, lightNode.intensity);
        sun.position.set(lightNode.position.x, lightNode.position.y, lightNode.position.z);
        if (lightNode.castShadow && !this.isSoftwareGl) {
          sun.castShadow = true;
          const shadowSize = this.isMobileQuality ? 512 : 1024;
          sun.shadow.mapSize.set(shadowSize, shadowSize);
          sun.shadow.camera.near = 4;
          sun.shadow.camera.far = 140;
          const d = 46;
          sun.shadow.camera.left = -d;
          sun.shadow.camera.right = d;
          sun.shadow.camera.top = d;
          sun.shadow.camera.bottom = -d;
          sun.shadow.bias = -0.0005;
          sun.shadow.normalBias = 0.025;
        }
        this.worldGroup.add(sun);
      } else if (lightNode.lightType === 'hemisphere') {
        const hemi = new THREE.HemisphereLight(
          lightNode.color,
          lightNode.groundColor ?? '#7a7463',
          lightNode.intensity,
        );
        hemi.position.set(lightNode.position.x, lightNode.position.y, lightNode.position.z);
        this.worldGroup.add(hemi);
      } else if (lightNode.lightType === 'point') {
        const pt = new THREE.PointLight(
          lightNode.color,
          lightNode.intensity,
          lightNode.range,
          2,
        );
        pt.position.set(lightNode.position.x, lightNode.position.y, lightNode.position.z);
        this.worldGroup.add(pt);
      } else if (lightNode.lightType === 'spot') {
        const spot = new THREE.SpotLight(
          lightNode.color,
          lightNode.intensity,
          lightNode.range,
          lightNode.angle,
          lightNode.penumbra,
          2,
        );
        spot.position.set(lightNode.position.x, lightNode.position.y, lightNode.position.z);
        this.worldGroup.add(spot);
      }
    }

    let partCount = 0;
    let dynamicCount = 0;

    // Build meshes for Part & SpawnLocation nodes
    for (const node of model.toDocument().nodes) {
      if (node.className === 'Part') {
        partCount++;
        if (!node.anchored) dynamicCount++;
        const geo = createPartGeometry(node);
        const mat = buildPartMaterial(
          node.material,
          node.color,
          node.roughness,
          node.metalness,
          node.transparency,
          node.size,
          this.textures,
          this.isSoftwareGl,
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = node.name;
        mesh.position.set(node.position.x, node.position.y, node.position.z);
        mesh.rotation.set(node.rotation.x, node.rotation.y, node.rotation.z);
        mesh.castShadow = node.castShadow;
        mesh.receiveShadow = node.receiveShadow;
        this.worldGroup.add(mesh);
        this.meshByPartId.set(node.id, mesh);
        this.disposableResources.push(geo, mat);

        if (!node.anchored) {
          const propShadowGeo = new THREE.CircleGeometry(Math.max(node.size.x, node.size.z) * 0.68, 20);
          propShadowGeo.rotateX(-Math.PI / 2);
          const propShadowMat = new THREE.MeshBasicMaterial({
            map: this.textures.contactShadow,
            transparent: true,
            depthWrite: false,
            opacity: 0.58,
          });
          const propShadow = new THREE.Mesh(propShadowGeo, propShadowMat);
          propShadow.position.set(node.position.x, 0.27, node.position.z);
          this.worldGroup.add(propShadow);
          this.propShadowByPartId.set(node.id, propShadow);
          this.disposableResources.push(propShadowGeo, propShadowMat);
        }
      } else if (node.className === 'SpawnLocation') {
        const group = new THREE.Group();
        group.name = node.name;
        group.position.set(node.position.x, node.position.y, node.position.z);
        group.rotation.set(node.rotation.x, node.rotation.y, node.rotation.z);

        const padGeo = new THREE.BoxGeometry(node.size.x, node.size.y, node.size.z);
        const padMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(node.color),
          roughness: 0.42,
          metalness: 0.15,
        });
        const padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.receiveShadow = true;
        padMesh.castShadow = false;
        group.add(padMesh);

        // Crisp concentric direction emblem on top (offset +0.02 to avoid Z-fighting)
        const ringGeo = new THREE.RingGeometry(1.15, 1.48, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfff8e7,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = node.size.y / 2 + 0.02;
        group.add(ring);

        this.worldGroup.add(group);
        this.disposableResources.push(padGeo, padMat, ringGeo, ringMat);
      }
    }

    this.physics = new PhysicsWorld(model, this.spawnPosition);
    this.resetCharacterToSpawn(false);

    useClientStore.getState().setPlaceStats(model.name, model.size, partCount, dynamicCount);
  }

  public resetCharacterToSpawn(playSound = true): void {
    this.jumpState = {
      verticalVelocity: 0,
      coyoteTimer: DEFAULT_MOVEMENT_CONFIG.coyoteDuration,
      jumpBufferTimer: 0,
      grounded: true,
    };
    this.wasGrounded = true;
    this.airVisualTimer = 0;
    this.jumpedThisFrame = false;
    this.stepSmoothOffsetY = 0;
    this.mpAccumDt = 0;
    this.mpAccumDx = 0;
    this.mpAccumDz = 0;
    this.mpLatchedJump = false;
    this.currCharPos = { ...this.spawnPosition };
    this.renderCharPos = { ...this.spawnPosition };
    this.characterYaw = this.spawnFacingYaw;
    this.orbitYaw = this.spawnFacingYaw;
    this.character.root.position.set(
      this.spawnPosition.x,
      this.spawnPosition.y,
      this.spawnPosition.z,
    );
    this.character.root.rotation.y = this.characterYaw;
    this.physics?.teleportCharacter(this.spawnPosition);
    if (playSound) this.audio.playRespawn();
    this.snapCameraNearCharacter();
  }

  private getCameraFraming(): CameraFraming {
    return computeAvatarCameraFraming({
      height: this.character.getTotalHeight(),
      width: this.character.getBodyWidth(),
      fovDeg: this.camera.fov,
      isNarrow: this.container.clientWidth < 768,
    });
  }

  public resetCamera(): void {
    const framing = this.getCameraFraming();
    this.orbitYaw = this.characterYaw;
    this.orbitPitch = 0.26;
    this.orbitDistance = framing.defaultDistance;
    this.audio.playClick();
  }

  public toggleShiftLock(): void {
    const next = !useClientStore.getState().shiftLock;
    useClientStore.getState().setShiftLock(next);
    this.audio.playClick();
    if (!next) {
      this.exitPointerLockSafe();
    }
  }

  public setAvatarConfig(config: AvatarConfig): void {
    const prevHeight = this.lastFramedAvatarHeight || this.character.getTotalHeight();
    this.character.setConfig(config);
    const nextHeight = this.character.getTotalHeight();
    const framing = this.getCameraFraming();
    // Proportionally rescale camera distance when avatar height changes so framing stays consistent
    if (prevHeight > 0 && Math.abs(nextHeight - prevHeight) > 0.01) {
      const ratio = nextHeight / prevHeight;
      this.orbitDistance = Math.max(
        framing.minDistance,
        Math.min(framing.maxDistance, this.orbitDistance * ratio),
      );
      this.savedPlayOrbitDistance = Math.max(
        framing.minDistance,
        Math.min(framing.maxDistance, this.savedPlayOrbitDistance * ratio),
      );
    }
    if (useClientStore.getState().showAvatarEditor) {
      this.orbitDistance = framing.editorDistance;
    }
    this.lastFramedAvatarHeight = nextHeight;
    useClientStore
      .getState()
      .setAvatarRuntimeInfo(
        this.character.getBodyPartNames().length,
        this.character.getAnimationState(),
      );
  }

  public setCustomClothing(
    slot: 'shirt' | 'pants' | 'tshirt',
    image: HTMLImageElement | null,
  ): void {
    this.character.setCustomClothing(slot, image);
  }

  public async loadCustomGlbAccessory(
    slot: AvatarAttachmentSlot,
    buffer: ArrayBuffer,
  ): Promise<void> {
    const { group } = await parseGlbAccessory(buffer, slot);
    this.character.setCustomGlbAccessory(slot, group);
  }

  public clearCustomGlbAccessory(slot: AvatarAttachmentSlot): void {
    this.character.setCustomGlbAccessory(slot, null);
  }

  public resetAvatarToDefault(): void {
    this.character.setCustomClothing('shirt', null);
    this.character.setCustomClothing('pants', null);
    this.character.setCustomClothing('tshirt', null);
    const slots: AvatarAttachmentSlot[] = ['Hat', 'Hair', 'Back', 'Waist', 'Grip'];
    for (const slot of slots) {
      this.character.setCustomGlbAccessory(slot, null);
    }
    useClientStore.getState().resetAvatar();
    this.setAvatarConfig(useClientStore.getState().avatar);
    this.audio.playClick();
  }

  public getAvatarPartNames(): string[] {
    return this.character.getBodyPartNames();
  }

  public getAvatarHeight(): number {
    return this.character.getTotalHeight();
  }

  public setLocalInputCallback(
    cb:
      | ((sample: {
          moveX: number;
          moveZ: number;
          yaw: number;
          jump: boolean;
          running: boolean;
          dt: number;
          claimedPos: Vec3;
        }) => void)
      | null,
  ): void {
    this.onLocalInputSample = cb;
  }

  public getPlayerSnapshot(): { pos: Vec3; yaw: number } {
    const pos = this.physics?.getCharacterFeetPosition() ?? { ...this.spawnPosition };
    return { pos, yaw: this.characterYaw };
  }

  public applyServerCorrection(x: number, y: number, z: number, vy: number, grounded: boolean): void {
    const target: Vec3 = { x, y, z };
    const dist = Math.hypot(
      x - this.currCharPos.x,
      y - this.currCharPos.y,
      z - this.currCharPos.z,
    );
    if (dist < 0.05) {
      return;
    }
    const prevVisualY = this.currCharPos.y + this.stepSmoothOffsetY;
    this.physics?.teleportCharacter(target);
    this.currCharPos = { ...target };
    this.renderCharPos = { ...target };
    if (dist <= 1.2) {
      this.stepSmoothOffsetY = Math.max(-0.6, Math.min(0.6, prevVisualY - y));
    } else {
      this.stepSmoothOffsetY = 0;
    }
    this.character.root.position.set(x, y + this.stepSmoothOffsetY, z);
    this.jumpState = {
      ...this.jumpState,
      verticalVelocity: vy,
      grounded,
    };
    this.wasGrounded = grounded;
    if (grounded) this.airVisualTimer = 0;
    this.mpAccumDt = 0;
    this.mpAccumDx = 0;
    this.mpAccumDz = 0;
    this.mpLatchedJump = false;
    if (dist > 3.0) {
      this.snapCameraNearCharacter();
    }
  }

  public upsertRemotePlayer(opts: {
    playerId: string;
    displayName: string;
    username: string;
    isGuest: boolean;
    x: number;
    y: number;
    z: number;
    yaw: number;
    avatarConfig: AvatarConfig;
  }): void {
    const existing = this.remoteVisuals.get(opts.playerId);
    if (existing) {
      existing.setAvatarConfig(opts.avatarConfig);
      existing.setTargetState({
        x: opts.x,
        y: opts.y,
        z: opts.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: opts.yaw,
        grounded: true,
      });
      return;
    }
    const visual = new RemotePlayerVisual({
      ...opts,
      contactShadowTex: this.textures.contactShadow,
    });
    this.remoteVisuals.set(opts.playerId, visual);
    this.scene.add(visual.root);
  }

  public removeRemotePlayer(playerId: string): void {
    const visual = this.remoteVisuals.get(playerId);
    if (!visual) return;
    this.scene.remove(visual.root);
    visual.dispose();
    this.remoteVisuals.delete(playerId);
  }

  public updateRemotePlayerAvatar(playerId: string, config: AvatarConfig): void {
    const visual = this.remoteVisuals.get(playerId);
    if (visual) {
      visual.setAvatarConfig(config);
    }
  }

  public updateRemotePlayerTarget(
    playerId: string,
    state: {
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      grounded: boolean;
    },
  ): void {
    const visual = this.remoteVisuals.get(playerId);
    if (visual) {
      visual.setTargetState(state);
    }
  }

  public triggerRemoteEmote(playerId: string): void {
    if (playerId === useClientStore.getState().mpSelfId) {
      this.character.triggerJumpSquash();
      return;
    }
    const visual = this.remoteVisuals.get(playerId);
    visual?.triggerEmoteBounce();
  }

  public spawnPingMarker(x: number, y: number, z: number, colorHex = '#f59e0b'): void {
    const geo = new THREE.RingGeometry(0.45, 0.72, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.08, z);
    this.scene.add(mesh);
    this.pingMarkers.push({ mesh, ttl: 2.2 });
  }

  public clearRemotePlayers(): void {
    for (const visual of this.remoteVisuals.values()) {
      this.scene.remove(visual.root);
      visual.dispose();
    }
    this.remoteVisuals.clear();
  }

  public exportPlaceJson(): string {
    return serializePlace(this.model, true);
  }

  public loadPlaceFromJson(rawJson: string): { ok: true; nodeCount: number } | { ok: false; error: string } {
    try {
      const nextModel = deserializePlace(rawJson);
      this.mountDataModel(nextModel);
      this.audio.playRespawn();
      return { ok: true, nodeCount: nextModel.size };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid place JSON';
      return { ok: false, error: msg };
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.input.touchX = x;
    this.input.touchY = y;
  }

  public setTouchJump(pressed: boolean): void {
    if (pressed && !this.input.jumpHeld) {
      this.jumpJustPressed = true;
    } else if (!pressed && this.input.jumpHeld) {
      this.jumpJustReleased = true;
    }
    this.input.jumpHeld = pressed;
  }

  public applyTouchLookDelta(dx: number, dy: number): void {
    const sens = 0.0065;
    this.orbitYaw -= dx * sens;
    this.orbitPitch = clampOrbitPitch(this.orbitPitch + dy * sens);
  }

  public applyCameraZoomDelta(delta: number): void {
    const framing = this.getCameraFraming();
    this.orbitDistance = Math.max(
      framing.minDistance,
      Math.min(framing.maxDistance, this.orbitDistance + delta),
    );
  }

  private snapCameraNearCharacter(): void {
    const feet = this.physics?.getCharacterFeetPosition() ?? this.spawnPosition;
    const framing = this.getCameraFraming();
    this.orbitDistance = Math.max(
      framing.minDistance,
      Math.min(framing.maxDistance, this.orbitDistance || framing.defaultDistance),
    );
    this.smoothCamPullDist = this.orbitDistance;
    this.smoothLookAt.set(feet.x, feet.y + framing.playTargetY, feet.z);
    const cosP = Math.cos(this.orbitPitch);
    this.smoothCamPos.set(
      this.smoothLookAt.x + Math.sin(this.orbitYaw) * cosP * this.orbitDistance,
      this.smoothLookAt.y + Math.sin(this.orbitPitch) * this.orbitDistance,
      this.smoothLookAt.z + Math.cos(this.orbitYaw) * cosP * this.orbitDistance,
    );
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore in sandboxed iframes that restrict pointer lock
    }
  }

  private clearHeldInputs(): void {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.jumpHeld = false;
    this.input.touchX = 0;
    this.input.touchY = 0;
    this.jumpJustPressed = false;
    this.jumpJustReleased = false;
    this.draggingOrbit = false;
    this.activeOrbitPointerId = null;
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.physics && !this.disposed) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    const typingInField =
      target !== null &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (typingInField) return;

    const store = useClientStore.getState();

    if (store.appState === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        store.setAppState('playing');
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (store.showMultiplayerDrawer) {
        store.setShowMultiplayerDrawer(false);
        return;
      }
      if (store.showAccountDrawer) {
        store.setShowAccountDrawer(false);
        return;
      }
      if (store.showAvatarEditor) {
        store.setShowAvatarEditor(false);
        return;
      }
      if (store.showSceneDrawer) {
        store.setShowSceneDrawer(false);
        return;
      }
      if (this.isPlaytest) return;
      if (store.appState === 'playing') {
        store.setAppState('paused');
      } else if (store.appState === 'paused') {
        store.setAppState('playing');
      }
      return;
    }

    if (!this.isPlaytest && store.appState !== 'playing') return;
    if (!this.isPlaytest && (store.showAccountDrawer || store.showMultiplayerDrawer)) return;

    if (store.showAvatarEditor) {
      if (e.code === 'KeyQ' && !e.repeat) {
        store.toggleRunning();
      }
      return;
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.forward = true;
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.backward = true;
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = true;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = true;
    else if (e.code === 'Space') {
      e.preventDefault();
      if (!this.input.jumpHeld) this.jumpJustPressed = true;
      this.input.jumpHeld = true;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) {
        this.toggleShiftLock();
      }
    } else if (e.code === 'KeyQ' && !e.repeat) {
      store.toggleRunning();
      this.audio.playClick();
    } else if (e.code === 'KeyR' && !e.repeat) {
      this.resetCharacterToSpawn(true);
    } else if (e.code === 'KeyM' && !e.repeat) {
      store.toggleMuted();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.forward = false;
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.backward = false;
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = false;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = false;
    else if (e.code === 'Space') {
      if (this.input.jumpHeld) this.jumpJustReleased = true;
      this.input.jumpHeld = false;
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    const store = useClientStore.getState();
    if (!this.isPlaytest && store.appState !== 'playing') return;
    if (e.pointerType === 'touch') return; // touch look handled by dedicated right-side zone
    this.draggingOrbit = true;
    this.activeOrbitPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const store = useClientStore.getState();
    if (!this.isPlaytest && store.appState !== 'playing') return;

    const sens = 0.0052;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.orbitYaw -= e.movementX * sens;
      this.orbitPitch = clampOrbitPitch(this.orbitPitch + e.movementY * sens);
      return;
    }

    if (this.draggingOrbit && this.activeOrbitPointerId === e.pointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYaw -= dx * sens;
      this.orbitPitch = clampOrbitPitch(this.orbitPitch + dy * sens);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.activeOrbitPointerId === e.pointerId) {
      this.draggingOrbit = false;
      this.activeOrbitPointerId = null;
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.isPlaytest && useClientStore.getState().appState !== 'playing') return;
    this.applyCameraZoomDelta(e.deltaY * 0.008);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onWindowBlur = (): void => {
    this.clearHeldInputs();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearHeldInputs();
    }
  };

  private readonly onWebGlContextLost = (e: Event): void => {
    e.preventDefault();
    log('error', 'webgl', 'WebGL context lost');
    useClientStore.getState().setError('تم فقدان سياق الرسوميات WebGL. أعد تحميل الصفحة للمتابعة.');
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onWebGlContextLost);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onWebGlContextLost);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = (): void => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private flushMpInputSample(
    running: boolean,
    activeSpeed: number,
  ): void {
    if (!this.onLocalInputSample || this.mpAccumDt < 0.01) return;
    const sampleDt = Math.min(0.15, this.mpAccumDt);
    const speedNorm = Math.max(1, activeSpeed);
    const avgVx = this.mpAccumDx / this.mpAccumDt;
    const avgVz = this.mpAccumDz / this.mpAccumDt;
    this.onLocalInputSample({
      moveX: Math.max(-1, Math.min(1, avgVx / speedNorm)),
      moveZ: Math.max(-1, Math.min(1, avgVz / speedNorm)),
      yaw: this.characterYaw,
      jump: this.mpLatchedJump || this.input.jumpHeld,
      running,
      dt: sampleDt,
      claimedPos: {
        x: this.currCharPos.x,
        y: this.currCharPos.y,
        z: this.currCharPos.z,
      },
    });
    this.mpAccumDt = 0;
    this.mpAccumDx = 0;
    this.mpAccumDz = 0;
    this.mpLatchedJump = false;
  }

  private stepPhysicsSlice(sliceDt: number): void {
    const physics = this.physics;
    if (!physics) return;

    const storeState = useClientStore.getState();
    const moveConfig = {
      ...DEFAULT_MOVEMENT_CONFIG,
      gravity: this.model.environment.gravity,
    };
    const prevSpeed = this.mpLastRunning ? 16.0 : moveConfig.walkSpeed;
    if (storeState.isRunning !== this.mpLastRunning && this.mpAccumDt >= 0.01) {
      this.flushMpInputSample(this.mpLastRunning, prevSpeed);
    }
    this.mpLastRunning = storeState.isRunning;

    const activeSpeed = storeState.isRunning ? 16.0 : moveConfig.walkSpeed;
    const moveVec =
      storeState.showAvatarEditor || storeState.showMultiplayerDrawer || storeState.showAccountDrawer
        ? { x: 0, z: 0 }
        : computeCameraRelativeMove(this.input, this.orbitYaw, activeSpeed);
    this.lastMoveVec = moveVec;

    const wasAscending = this.jumpState.verticalVelocity > 0;
    const jumpReleasedThisStep = this.jumpJustReleased;
    const jumpOut = stepJumpVertical(
      this.jumpState,
      this.jumpJustPressed,
      this.jumpJustReleased,
      this.input.jumpHeld,
      sliceDt,
      moveConfig,
    );
    this.jumpJustPressed = false;
    this.jumpJustReleased = false;
    const jumpCutHappened =
      jumpReleasedThisStep && wasAscending && !this.input.jumpHeld && !jumpOut.jumped;

    if (jumpOut.jumped) {
      this.jumpedThisFrame = true;
      this.airVisualTimer = 0.1;
      this.character.triggerJumpSquash();
      this.audio.playJump();
    }

    const moveResult = physics.moveCharacter(
      moveVec.x * sliceDt,
      jumpOut.next.verticalVelocity * sliceDt,
      moveVec.z * sliceDt,
    );

    physics.step(sliceDt);

    const prevVy = this.jumpState.verticalVelocity;
    this.jumpState = {
      ...jumpOut.next,
      grounded: moveResult.grounded,
    };

    if (moveResult.grounded) {
      if (!this.wasGrounded && (this.airVisualTimer >= 0.085 || Math.abs(prevVy) > 4.2)) {
        const impact = Math.abs(prevVy);
        this.character.triggerLandSquash(impact);
        this.audio.playLand(impact);
      }
      this.airVisualTimer = 0;
    } else {
      this.airVisualTimer += sliceDt;
    }
    this.wasGrounded = moveResult.grounded;

    const currentFeet = physics.getCharacterFeetPosition();
    this.currCharPos = { ...currentFeet };

    // Out-of-bounds respawn guard
    if (currentFeet.y < -20) {
      this.resetCharacterToSpawn(true);
      return;
    }

    if (this.onLocalInputSample) {
      this.mpAccumDt += sliceDt;
      this.mpAccumDx += moveVec.x * sliceDt;
      this.mpAccumDz += moveVec.z * sliceDt;
      if (jumpOut.jumped) {
        this.mpLatchedJump = true;
      }
      if (
        this.mpAccumDt >= 0.05 - 1e-4 ||
        jumpOut.jumped ||
        (jumpCutHappened && this.mpAccumDt >= 0.01)
      ) {
        this.flushMpInputSample(storeState.isRunning, activeSpeed);
      }
    }
  }

  private stepSimulation(dt: number): void {
    const physics = this.physics;
    if (!physics) return;

    const appState = this.lastState;
    if (appState === 'paused' || appState === 'error') {
      return;
    }

    if (appState === 'title') {
      // Gentle courtyard flyover framing the SpawnLocation & full Beacon Tower spire
      const angle = this.elapsed * 0.14;
      const radius = 34;
      const camX = Math.sin(angle) * radius;
      const camZ = Math.cos(angle) * radius - 8;
      const camY = 14.5 + Math.sin(this.elapsed * 0.3) * 1.4;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(0, 10.5, -20);
      this.character.updateAnimation(dt, 0, true, 0, this.elapsed);
      return;
    }

    // Playing state — advance physics on exact frame dt (sub-stepping only when dt > ~1/60s)
    // to eliminate 60 Hz VSync 0/1/2 step sawtooth aliasing while keeping Rapier stable.
    const frameStartFeetY = this.currCharPos.y;
    const wasGroundedAtStart = this.jumpState.grounded;
    this.jumpedThisFrame = false;

    const subSteps =
      dt <= WorldEngine.FIXED_DT + 0.0025
        ? 1
        : Math.min(4, Math.ceil(dt / WorldEngine.FIXED_DT));
    const sliceDt = dt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      this.stepPhysicsSlice(sliceDt);
    }

    // Smooth sudden grounded autostep / snapToGround height pops (e.g. spawn pad / steps)
    if (wasGroundedAtStart && this.jumpState.grounded && !this.jumpedThisFrame) {
      const stepDeltaY = this.currCharPos.y - frameStartFeetY;
      if (Math.abs(stepDeltaY) > 0.02 && Math.abs(stepDeltaY) < 0.65) {
        this.stepSmoothOffsetY = Math.max(-0.55, Math.min(0.55, this.stepSmoothOffsetY - stepDeltaY));
      }
    }
    this.stepSmoothOffsetY *= Math.exp(-22 * dt);
    if (Math.abs(this.stepSmoothOffsetY) < 0.0005) {
      this.stepSmoothOffsetY = 0;
    }

    this.renderCharPos = {
      x: this.currCharPos.x,
      y: this.currCharPos.y + this.stepSmoothOffsetY,
      z: this.currCharPos.z,
    };

    // Sync dynamic physics props (crates & balls) + their ground contact shadows
    for (const binding of physics.dynamicBindings) {
      const obj = this.meshByPartId.get(binding.partId);
      if (!obj) continue;
      const t = binding.body.translation();
      const r = binding.body.rotation();
      obj.position.set(t.x, t.y, t.z);
      obj.quaternion.set(r.x, r.y, r.z, r.w);
      const pShadow = this.propShadowByPartId.get(binding.partId);
      if (pShadow) {
        const floorY = Math.abs(t.x) < 2.8 && t.z < 11.5 && t.z > -19 ? 0.29 : 0.255;
        const heightAboveFloor = Math.max(0, t.y - floorY - 0.55);
        pShadow.position.set(t.x, floorY, t.z);
        const s = Math.max(0.35, 1 - heightAboveFloor * 0.14);
        pShadow.scale.setScalar(s);
        pShadow.visible = heightAboveFloor < 5;
      }
    }

    const storeState = useClientStore.getState();
    const currentFeet = this.renderCharPos;
    this.character.root.position.set(currentFeet.x, currentFeet.y, currentFeet.z);

    const targetYaw = computeTargetFacingYaw(
      this.shiftLock,
      this.orbitYaw,
      this.lastMoveVec,
      this.characterYaw,
    );
    const yawDiff = shortestAngleDelta(this.characterYaw, targetYaw);
    this.characterYaw += yawDiff * (1 - Math.exp(-14 * dt));
    this.character.root.rotation.y = this.characterYaw;

    const horizSpeed = Math.hypot(this.lastMoveVec.x, this.lastMoveVec.z);
    // Debounce 1-2 frame grounded flickers over curbs/steps so run animation never stutters into jump
    const animGrounded =
      this.jumpState.grounded || (this.airVisualTimer < 0.085 && this.jumpState.verticalVelocity <= 0.5);
    this.character.updateAnimation(
      dt,
      horizSpeed,
      animGrounded,
      this.jumpState.verticalVelocity,
      this.elapsed,
      storeState.showAvatarEditor ? storeState.avatarPreviewAnim : null,
    );

    // Grounded contact shadow follows surface beneath player
    const groundDist = physics.castGroundDistance(this.currCharPos, 10);
    if (groundDist !== null) {
      this.contactShadowMesh.visible = true;
      const groundY = this.currCharPos.y - groundDist + 0.025;
      this.contactShadowMesh.position.set(currentFeet.x, groundY, currentFeet.z);
      const shrink = Math.max(0.45, 1 - groundDist * 0.08);
      this.contactShadowMesh.scale.setScalar(shrink);
    } else {
      this.contactShadowMesh.visible = false;
    }

    // Third-person orbit camera derived strictly from active avatar height & width
    const isEditorOpen = storeState.showAvatarEditor;
    const targetEditorBlend = isEditorOpen ? 1 : 0;
    this.editorCamBlend += (targetEditorBlend - this.editorCamBlend) * (1 - Math.exp(-14 * dt));
    const framing = this.getCameraFraming();
    const camRightX = Math.cos(this.orbitYaw);
    const camRightZ = -Math.sin(this.orbitYaw);

    const playSide = this.shiftLock ? framing.shiftLockSideOffset : 0;
    const editorSide = framing.editorSideOffset;
    const sideOffset = playSide + (editorSide - playSide) * this.editorCamBlend;
    const targetYOffset =
      framing.playTargetY + (framing.editorTargetY - framing.playTargetY) * this.editorCamBlend;

    this._tmpCamTarget.set(
      currentFeet.x + camRightX * sideOffset,
      currentFeet.y + targetYOffset,
      currentFeet.z + camRightZ * sideOffset,
    );

    const cosP = Math.cos(this.orbitPitch);
    const sinP = Math.sin(this.orbitPitch);
    const sinY = Math.sin(this.orbitYaw);
    const cosY = Math.cos(this.orbitYaw);

    this._tmpRayDir.set(sinY * cosP, sinP, cosY * cosP).normalize();
    const clampedPlayDist = Math.max(
      framing.minDistance,
      Math.min(framing.maxDistance, this.orbitDistance),
    );
    const desiredDist = isEditorOpen ? framing.editorDistance : clampedPlayDist;
    const safeDist = physics.castCameraPullIn(
      { x: this._tmpCamTarget.x, y: this._tmpCamTarget.y, z: this._tmpCamTarget.z },
      { x: this._tmpRayDir.x, y: this._tmpRayDir.y, z: this._tmpRayDir.z },
      desiredDist,
    );
    const pullRate = safeDist < this.smoothCamPullDist ? 26 : 9;
    this.smoothCamPullDist += (safeDist - this.smoothCamPullDist) * (1 - Math.exp(-pullRate * dt));

    this._tmpDesiredCam.copy(this._tmpCamTarget).addScaledVector(this._tmpRayDir, this.smoothCamPullDist);
    // Keep camera safely above ground relative to character feet
    const minCamY = currentFeet.y + framing.minCameraYAboveFeet;
    if (this._tmpDesiredCam.y < minCamY) this._tmpDesiredCam.y = minCamY;

    this.smoothLookAt.copy(this._tmpCamTarget);
    this.smoothCamPos.copy(this._tmpDesiredCam);

    this.camera.position.copy(this.smoothCamPos);
    this._tmpVec.copy(this.smoothLookAt);
    if (!isEditorOpen && this.shiftLock) {
      // Aim slightly ahead of player shoulder so reticle aligns with forward travel
      this._tmpVec.x -= sinY * 4;
      this._tmpVec.z -= cosY * 4;
    }
    this.camera.lookAt(this._tmpVec);

    // Update remote multiplayer avatars (smooth interpolation) & transient ping markers
    for (const visual of this.remoteVisuals.values()) {
      visual.update(dt, this.elapsed);
    }
    for (let i = this.pingMarkers.length - 1; i >= 0; i--) {
      const m = this.pingMarkers[i]!;
      m.ttl -= dt;
      if (m.ttl <= 0) {
        this.scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        (m.mesh.material as THREE.Material).dispose();
        this.pingMarkers.splice(i, 1);
      } else {
        const progress = 1 - m.ttl / 2.2;
        m.mesh.scale.setScalar(1 + progress * 2.1);
        (m.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - progress);
      }
    }

    // Throttle React HUD coordinate & avatar runtime sync (~8 Hz max)
    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.125) {
      this.hudThrottleTimer = 0;
      storeState.setPlayerCoords({
        x: Math.round(this.currCharPos.x * 10) / 10,
        y: Math.round(this.currCharPos.y * 10) / 10,
        z: Math.round(this.currCharPos.z * 10) / 10,
        grounded: this.jumpState.grounded,
      });
      storeState.setAvatarRuntimeInfo(
        this.character.getBodyPartNames().length,
        this.character.getAnimationState(),
      );
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.resizeObserver.disconnect();
    if (this.storeUnsub) this.storeUnsub();
    this.clearWorld();
    this.clearRemotePlayers();
    for (const m of this.pingMarkers) {
      this.scene.remove(m.mesh);
      m.mesh.geometry.dispose();
      (m.mesh.material as THREE.Material).dispose();
    }
    this.pingMarkers = [];
    this.character.dispose();
    this.contactShadowMesh.geometry.dispose();
    (this.contactShadowMesh.material as THREE.Material).dispose();
    this.textures.dispose();
    this.audio.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
