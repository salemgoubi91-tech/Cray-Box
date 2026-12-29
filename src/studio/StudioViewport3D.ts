import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PartNode, PlaceDocument, SceneNode } from '../scene-format/schema';
import { buildPartMaterial, createProceduralTextureSet, type ProceduralTextureSet } from '../client/textures';

export type StudioToolMode = 'select' | 'move' | 'rotate' | 'scale';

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
  const geo = new THREE.SphereGeometry(260, 20, 14);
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

export interface StudioTransformPatch {
  nodeId: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  size?: { x: number; y: number; z: number };
}

export interface StudioViewportCallbacks {
  onSelectNode: (nodeId: string | null) => void;
  onCommitTransform: (patch: StudioTransformPatch) => void;
}

export class StudioViewport3D {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly orbit: OrbitControls;
  private readonly transform: TransformControls;
  private readonly transformHelper: THREE.Object3D;
  private readonly textures: ProceduralTextureSet;
  private readonly isSoftwareGl: boolean;
  private readonly worldGroup: THREE.Group;
  private readonly gridHelper: THREE.GridHelper;
  private readonly selectionBox: THREE.BoxHelper;
  private readonly callbacks: StudioViewportCallbacks;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private objectByNodeId = new Map<string, THREE.Object3D>();
  private nodeById = new Map<string, SceneNode>();
  private pickables: THREE.Object3D[] = [];
  private disposableResources: Array<{ dispose: () => void }> = [];

  private selectedNodeId: string | null = null;
  private toolMode: StudioToolMode = 'move';
  private snapEnabled = true;
  private isDraggingGizmo = false;
  private pointerDownPos = { x: 0, y: 0 };

  private readonly resizeObserver: ResizeObserver;
  private renderScheduled = false;
  private renderTimerId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: StudioViewportCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'studio-viewport-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.2, 420);
    this.camera.position.set(16, 13, 22);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.textures = createProceduralTextureSet(this.renderer.capabilities.getMaxAnisotropy());
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'StudioWorldRoot';
    this.scene.add(this.worldGroup);

    this.gridHelper = new THREE.GridHelper(120, 60, 0x94a3b8, 0x475569);
    this.gridHelper.position.y = 0.01;
    const gridMat = this.gridHelper.material;
    if (Array.isArray(gridMat)) {
      for (const m of gridMat) {
        m.transparent = true;
        m.opacity = 0.22;
      }
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.22;
    }
    this.scene.add(this.gridHelper);

    const dummyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    this.selectionBox = new THREE.BoxHelper(dummyMesh, 0xf59e0b);
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);
    dummyMesh.geometry.dispose();

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = !this.isSoftwareGl;
    this.orbit.dampingFactor = 0.09;
    this.orbit.maxDistance = 180;
    this.orbit.minDistance = 2.5;
    this.orbit.maxPolarAngle = Math.PI * 0.49;
    this.orbit.target.set(0, 1.8, 0);
    this.orbit.addEventListener('change', () => this.requestRender());

    this.transform = new TransformControls(this.camera, this.renderer.domElement);
    this.transformHelper = this.transform.getHelper();
    this.scene.add(this.transformHelper);
    this.applySnapSettings();

    this.transform.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as { value?: unknown }).value);
      this.isDraggingGizmo = dragging;
      this.orbit.enabled = !dragging;
      if (!dragging) {
        this.emitTransformCommit();
      }
      this.requestRender();
    });

    this.transform.addEventListener('objectChange', () => {
      if (this.selectionBox.visible) {
        this.selectionBox.update();
      }
      this.requestRender();
    });

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();
  }

  public setDocument(doc: PlaceDocument): void {
    this.clearWorld();

    const env = doc.environment;
    this.scene.background = new THREE.Color(env.skyHorizonColor);
    this.scene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    this.renderer.toneMappingExposure = env.exposure;

    const sky = createSkyDome(env.skyTopColor, env.skyHorizonColor, env.skyBottomColor);
    this.worldGroup.add(sky);
    this.disposableResources.push(sky.geometry, sky.material as THREE.Material);

    for (const node of doc.nodes) {
      this.nodeById.set(node.id, node);

      if (node.className === 'Light') {
        if (node.enabled) {
          if (node.lightType === 'directional') {
            const sun = new THREE.DirectionalLight(node.color, node.intensity);
            sun.position.set(node.position.x, node.position.y, node.position.z);
            this.worldGroup.add(sun);
          } else if (node.lightType === 'hemisphere') {
            const hemi = new THREE.HemisphereLight(
              node.color,
              node.groundColor ?? '#64748b',
              node.intensity,
            );
            hemi.position.set(node.position.x, node.position.y, node.position.z);
            this.worldGroup.add(hemi);
          } else if (node.lightType === 'point') {
            const pt = new THREE.PointLight(node.color, node.intensity, node.range, 2);
            pt.position.set(node.position.x, node.position.y, node.position.z);
            this.worldGroup.add(pt);
          } else if (node.lightType === 'spot') {
            const spot = new THREE.SpotLight(
              node.color,
              node.intensity,
              node.range,
              node.angle,
              node.penumbra,
              2,
            );
            spot.position.set(node.position.x, node.position.y, node.position.z);
            this.worldGroup.add(spot);
          }
        }

        // Selectable gizmo sphere for every Light node
        const bulbGeo = new THREE.SphereGeometry(0.45, 14, 10);
        const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(node.color) });
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.name = node.name;
        bulb.position.set(node.position.x, node.position.y, node.position.z);
        bulb.userData.studioNodeId = node.id;
        this.worldGroup.add(bulb);
        this.objectByNodeId.set(node.id, bulb);
        this.pickables.push(bulb);
        this.disposableResources.push(bulbGeo, bulbMat);
      } else if (node.className === 'Part') {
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
        mesh.userData.studioNodeId = node.id;
        this.worldGroup.add(mesh);
        this.objectByNodeId.set(node.id, mesh);
        this.pickables.push(mesh);
        this.disposableResources.push(geo, mat);
      } else if (node.className === 'SpawnLocation') {
        const group = new THREE.Group();
        group.name = node.name;
        group.position.set(node.position.x, node.position.y, node.position.z);
        group.rotation.set(node.rotation.x, node.rotation.y, node.rotation.z);
        group.userData.studioNodeId = node.id;

        const padGeo = new THREE.BoxGeometry(node.size.x, node.size.y, node.size.z);
        const padMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(node.color),
          roughness: 0.42,
          metalness: 0.14,
        });
        const padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.userData.studioNodeId = node.id;
        padMesh.receiveShadow = true;
        group.add(padMesh);

        const ringGeo = new THREE.RingGeometry(1.15, 1.48, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfff8e7,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = node.size.y / 2 + 0.02;
        ring.userData.studioNodeId = node.id;
        group.add(ring);

        this.worldGroup.add(group);
        this.objectByNodeId.set(node.id, group);
        this.pickables.push(padMesh, ring);
        this.disposableResources.push(padGeo, padMat, ringGeo, ringMat);
      }
    }

    this.syncSelection();
    this.requestRender(true);
  }

  public setSelectedNode(nodeId: string | null): void {
    this.selectedNodeId = nodeId;
    this.syncSelection();
    this.requestRender(true);
  }

  public setToolMode(mode: StudioToolMode): void {
    this.toolMode = mode;
    this.syncSelection();
    this.requestRender(true);
  }

  public setSnapEnabled(enabled: boolean): void {
    this.snapEnabled = enabled;
    this.applySnapSettings();
  }

  public focusNode(nodeId: string): void {
    const obj = this.objectByNodeId.get(nodeId);
    if (!obj) return;
    const box = new THREE.Box3().setFromObject(obj);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const radius = Math.max(4, size.length() * 1.35);

    this.orbit.target.copy(center);
    const offset = new THREE.Vector3(radius * 0.75, radius * 0.52, radius * 0.85);
    this.camera.position.copy(center).add(offset);
    this.orbit.update();
    this.requestRender(true);
  }

  private applySnapSettings(): void {
    if (this.snapEnabled) {
      this.transform.setTranslationSnap(0.5);
      this.transform.setRotationSnap(THREE.MathUtils.degToRad(15));
      this.transform.setScaleSnap(0.1);
    } else {
      this.transform.setTranslationSnap(null);
      this.transform.setRotationSnap(null);
      this.transform.setScaleSnap(null);
    }
  }

  private syncSelection(): void {
    const obj = this.selectedNodeId ? this.objectByNodeId.get(this.selectedNodeId) : undefined;
    const node = this.selectedNodeId ? this.nodeById.get(this.selectedNodeId) : undefined;

    if (!obj || !node) {
      this.selectionBox.visible = false;
      this.transform.detach();
      this.transformHelper.visible = false;
      return;
    }

    this.selectionBox.setFromObject(obj);
    this.selectionBox.visible = true;

    const canScale = node.className === 'Part' || node.className === 'SpawnLocation';
    if (this.toolMode === 'select' || (this.toolMode === 'scale' && !canScale)) {
      this.transform.detach();
      this.transformHelper.visible = false;
      return;
    }

    const tcMode =
      this.toolMode === 'move' ? 'translate' : this.toolMode === 'rotate' ? 'rotate' : 'scale';
    this.transform.setMode(tcMode);
    this.transform.attach(obj);
    this.transformHelper.visible = true;
  }

  private emitTransformCommit(): void {
    if (!this.selectedNodeId) return;
    const obj = this.objectByNodeId.get(this.selectedNodeId);
    const node = this.nodeById.get(this.selectedNodeId);
    if (!obj || !node) return;

    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const patch: StudioTransformPatch = {
      nodeId: node.id,
      position: {
        x: round3(obj.position.x),
        y: round3(obj.position.y),
        z: round3(obj.position.z),
      },
      rotation: {
        x: round3(obj.rotation.x),
        y: round3(obj.rotation.y),
        z: round3(obj.rotation.z),
      },
    };

    if (node.className === 'Part' || node.className === 'SpawnLocation') {
      const clampSize = (v: number, maxVal: number) =>
        Math.max(0.2, Math.min(maxVal, round3(v)));
      const maxDim = node.className === 'SpawnLocation' ? 64 : 2048;
      const sx = clampSize(node.size.x * Math.abs(obj.scale.x), maxDim);
      const sy = clampSize(node.size.y * Math.abs(obj.scale.y), node.className === 'SpawnLocation' ? 16 : 2048);
      const sz = clampSize(node.size.z * Math.abs(obj.scale.z), maxDim);
      if (
        Math.abs(sx - node.size.x) > 0.001 ||
        Math.abs(sy - node.size.y) > 0.001 ||
        Math.abs(sz - node.size.z) > 0.001
      ) {
        patch.size = { x: sx, y: sy, z: sz };
      }
      obj.scale.set(1, 1, 1);
    }

    this.callbacks.onCommitTransform(patch);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.isDraggingGizmo || e.button !== 0) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const hitNodeId = hits[0]!.object.userData.studioNodeId as string | undefined;
      if (hitNodeId) {
        this.callbacks.onSelectNode(hitNodeId);
      }
    }
  };

  private clearWorld(): void {
    this.transform.detach();
    this.transformHelper.visible = false;
    this.selectionBox.visible = false;
    this.objectByNodeId.clear();
    this.nodeById.clear();
    this.pickables = [];
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]!);
    }
    for (const r of this.disposableResources) {
      r.dispose();
    }
    this.disposableResources = [];
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender(true);
  }

  private requestRender(immediate = false): void {
    if (this.disposed) return;
    if (immediate) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    const delay = this.isSoftwareGl ? 32 : 16;
    this.renderTimerId = window.setTimeout(() => {
      this.renderScheduled = false;
      if (!this.disposed) {
        this.renderer.render(this.scene, this.camera);
      }
    }, delay);
  }

  public dispose(): void {
    this.disposed = true;
    window.clearTimeout(this.renderTimerId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.clearWorld();
    this.orbit.dispose();
    this.transform.dispose();
    this.gridHelper.geometry.dispose();
    if (Array.isArray(this.gridHelper.material)) {
      for (const m of this.gridHelper.material) m.dispose();
    } else {
      this.gridHelper.material.dispose();
    }
    this.selectionBox.geometry.dispose();
    (this.selectionBox.material as THREE.Material).dispose();
    this.textures.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
