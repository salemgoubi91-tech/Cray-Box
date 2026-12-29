import { DataModel } from './datamodel';
import {
  AttachmentNode,
  FolderNode,
  InstanceNode,
  LightNode,
  ModelNode,
  PartMaterial,
  PartNode,
  PartShape,
  PlaceDocument,
  SCENE_SCHEMA_VERSION,
  SceneNode,
  ScriptNode,
  SpawnLocationNode,
} from './schema';

function deterministicUuid(index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `cb000000-0000-4000-8000-${hex}`;
}

interface PartSpec {
  name: string;
  parentId: string;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
  material?: PartMaterial;
  shape?: PartShape;
  rx?: number;
  ry?: number;
  rz?: number;
  roughness?: number;
  metalness?: number;
  transparency?: number;
  anchored?: boolean;
  canCollide?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tags?: string[];
}

export function buildSamplePlaceDocument(): PlaceDocument {
  let seq = 1;
  const nextId = (): string => deterministicUuid(seq++);
  const nodes: SceneNode[] = [];

  const rootId = nextId();
  const root: InstanceNode = {
    id: rootId,
    className: 'Instance',
    name: 'Workspace',
    parentId: null,
    attributes: { theme: 'sunlit_courtyard', versionLabel: '1.0' },
    tags: ['root'],
  };
  nodes.push(root);

  const addFolder = (name: string, parentId: string): string => {
    const id = nextId();
    const node: FolderNode = {
      id,
      className: 'Folder',
      name,
      parentId,
      attributes: {},
      tags: [],
    };
    nodes.push(node);
    return id;
  };

  const addModel = (name: string, parentId: string, tags: string[] = []): string => {
    const id = nextId();
    const node: ModelNode = {
      id,
      className: 'Model',
      name,
      parentId,
      primaryPartId: null,
      attributes: {},
      tags,
    };
    nodes.push(node);
    return id;
  };

  const setModelPrimary = (modelId: string, partId: string): void => {
    const found = nodes.find((n) => n.id === modelId);
    if (found && found.className === 'Model') {
      found.primaryPartId = partId;
    }
  };

  const addPart = (spec: PartSpec): string => {
    const id = nextId();
    const node: PartNode = {
      id,
      className: 'Part',
      name: spec.name,
      parentId: spec.parentId,
      shape: spec.shape ?? 'box',
      position: { x: spec.x, y: spec.y, z: spec.z },
      rotation: { x: spec.rx ?? 0, y: spec.ry ?? 0, z: spec.rz ?? 0 },
      size: { x: spec.sx, y: spec.sy, z: spec.sz },
      color: spec.color,
      material: spec.material ?? 'studs',
      roughness: spec.roughness ?? 0.65,
      metalness: spec.metalness ?? 0.05,
      transparency: spec.transparency ?? 0,
      anchored: spec.anchored ?? true,
      canCollide: spec.canCollide ?? true,
      castShadow: spec.castShadow ?? true,
      receiveShadow: spec.receiveShadow ?? true,
      attributes: {},
      tags: spec.tags ?? [],
    };
    nodes.push(node);
    return id;
  };

  const addLight = (
    name: string,
    parentId: string,
    lightType: LightNode['lightType'],
    position: { x: number; y: number; z: number },
    color: string,
    intensity: number,
    options?: { groundColor?: string; range?: number; castShadow?: boolean },
  ): string => {
    const id = nextId();
    const node: LightNode = {
      id,
      className: 'Light',
      name,
      parentId,
      lightType,
      color,
      groundColor: options?.groundColor,
      intensity,
      range: options?.range ?? 24,
      angle: 0.65,
      penumbra: 0.35,
      position,
      rotation: { x: 0, y: 0, z: 0 },
      castShadow: options?.castShadow ?? false,
      enabled: true,
      attributes: {},
      tags: [],
    };
    nodes.push(node);
    return id;
  };

  const addAttachment = (
    name: string,
    parentId: string,
    attachmentPoint: AttachmentNode['attachmentPoint'],
    position: { x: number; y: number; z: number },
  ): string => {
    const id = nextId();
    const node: AttachmentNode = {
      id,
      className: 'Attachment',
      name,
      parentId,
      attachmentPoint,
      position,
      rotation: { x: 0, y: 0, z: 0 },
      attributes: {},
      tags: [],
    };
    nodes.push(node);
    return id;
  };

  const addScript = (
    name: string,
    parentId: string,
    scriptType: ScriptNode['scriptType'],
    source: string,
  ): string => {
    const id = nextId();
    const node: ScriptNode = {
      id,
      className: 'Script',
      name,
      parentId,
      scriptType,
      source,
      enabled: true,
      attributes: {},
      tags: ['sandbox_stage8'],
    };
    nodes.push(node);
    return id;
  };

  // Top-level organizational folders
  const terrainFolder = addFolder('Terrain', rootId);
  const plazaFolder = addFolder('Courtyard', rootId);
  const parkourFolder = addFolder('JumpCourse', rootId);
  const propsFolder = addFolder('DynamicProps', rootId);
  const natureFolder = addFolder('Nature', rootId);
  const lightingFolder = addFolder('Lighting', rootId);
  const scriptsFolder = addFolder('ServerScripts', rootId);

  // Lighting setup (warm key + cool sky/ground fill + warm practical lanterns)
  addLight(
    'SunKeyLight',
    lightingFolder,
    'directional',
    { x: 26, y: 42, z: 24 },
    '#ffe8c2',
    1.78,
    { castShadow: true },
  );
  addLight(
    'SkyHemisphere',
    lightingFolder,
    'hemisphere',
    { x: 0, y: 50, z: 0 },
    '#7fb8ff',
    0.58,
    { groundColor: '#5c5546' },
  );
  addLight(
    'BeaconLantern',
    lightingFolder,
    'point',
    { x: 0, y: 24.4, z: -24 },
    '#ffd166',
    3.4,
    { range: 36 },
  );
  addLight(
    'GazeboLantern',
    lightingFolder,
    'point',
    { x: -14.5, y: 4.3, z: -4 },
    '#ffd178',
    2.5,
    { range: 18 },
  );

  // Extended meadow ground (top surface exactly Y = 0)
  addPart({
    name: 'MeadowBase',
    parentId: terrainFolder,
    x: 0,
    y: -2,
    z: 0,
    sx: 220,
    sy: 4,
    sz: 220,
    color: '#4e8f44',
    material: 'grass',
    roughness: 0.94,
    metalness: 0.0,
    castShadow: false,
    receiveShadow: true,
    tags: ['ground'],
  });

  // Natural layered hillside perimeter mounds (no indoor box walls)
  const hillSpecs: Array<[number, number, number, number, number, string]> = [
    [-46, -34, 28, 5.5, 22, '#45833c'],
    [48, -32, 30, 6.2, 24, '#417d39'],
    [0, -56, 44, 7.5, 24, '#3d7735'],
    [-56, 12, 24, 4.8, 30, '#498740'],
    [56, 14, 26, 5.0, 28, '#45823c'],
    [-38, 48, 32, 4.4, 22, '#4a8841'],
    [36, 50, 30, 4.6, 22, '#427f3a'],
    [0, 58, 38, 3.8, 18, '#4b8a42'],
  ];
  hillSpecs.forEach(([hx, hz, sx, sy, sz, color], idx) => {
    addPart({
      name: `PerimeterHill_${idx + 1}`,
      parentId: terrainFolder,
      x: hx,
      y: sy / 2 - 0.1,
      z: hz,
      sx,
      sy,
      sz,
      color,
      material: 'grass',
      roughness: 0.94,
      metalness: 0,
    });
  });

  // Central stone plaza (top at Y = 0.24)
  addPart({
    name: 'CourtyardDeck',
    parentId: plazaFolder,
    x: 0,
    y: 0.12,
    z: 0,
    sx: 32,
    sy: 0.24,
    sz: 34,
    color: '#c9bda8',
    material: 'concrete',
    roughness: 0.88,
    metalness: 0.02,
    castShadow: false,
  });

  // Inset runner walkway from spawn to Beacon Tower (top at Y = 0.28)
  addPart({
    name: 'CentralWalkway',
    parentId: plazaFolder,
    x: 0,
    y: 0.26,
    z: -4,
    sx: 5.4,
    sy: 0.04,
    sz: 30,
    color: '#9e9280',
    material: 'studs',
    roughness: 0.78,
    metalness: 0.03,
    castShadow: false,
  });

  // Low courtyard corner curbs & bollards
  const curbOffsets: Array<[number, number, number, number]> = [
    [0, 17.15, 32.6, 0.7],
    [-16.15, 0, 0.7, 34.6],
    [16.15, 0, 0.7, 34.6],
    [-9.5, -17.15, 13.6, 0.7],
    [9.5, -17.15, 13.6, 0.7],
  ];
  curbOffsets.forEach(([cx, cz, sx, sz], i) => {
    addPart({
      name: `CourtyardCurb_${i + 1}`,
      parentId: plazaFolder,
      x: cx,
      y: 0.34,
      z: cz,
      sx,
      sy: 0.68,
      sz,
      color: '#948978',
      material: 'concrete',
      roughness: 0.85,
    });
  });

  // SpawnLocation pad facing -Z straight toward the Beacon Tower landmark
  const spawnId = nextId();
  const spawnNode: SpawnLocationNode = {
    id: spawnId,
    className: 'SpawnLocation',
    name: 'MainSpawn',
    parentId: plazaFolder,
    position: { x: 0, y: 0.36, z: 10 },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: 4.8, y: 0.2, z: 4.8 },
    color: '#f59e0b',
    transparency: 0,
    canCollide: true,
    enabled: true,
    neutral: true,
    facingYaw: 0,
    attributes: { spawnGroup: 'default' },
    tags: ['spawn'],
  };
  nodes.push(spawnNode);
  addAttachment('SpawnBadgeSocket', spawnId, 'Custom', { x: 0, y: 0.12, z: 0 });

  // Hero Landmark: Sunlit Beacon Arch & Tower at (0, 0, -24)
  const towerModel = addModel('BeaconTower', plazaFolder, ['landmark']);
  const towerBaseId = addPart({
    name: 'TowerPlinthLower',
    parentId: towerModel,
    x: 0,
    y: 0.6,
    z: -24,
    sx: 13,
    sy: 1.2,
    sz: 12,
    color: '#d8cfbe',
    material: 'concrete',
    roughness: 0.82,
  });
  setModelPrimary(towerModel, towerBaseId);
  addPart({
    name: 'TowerPlinthUpper',
    parentId: towerModel,
    x: 0,
    y: 1.55,
    z: -24,
    sx: 10.2,
    sy: 0.7,
    sz: 9.6,
    color: '#cdc2b0',
    material: 'concrete',
    roughness: 0.8,
  });
  // Wide twin pillars forming an open walkable arch
  addPart({
    name: 'ArchPillarLeft',
    parentId: towerModel,
    x: -3.5,
    y: 7.4,
    z: -24,
    sx: 2.4,
    sy: 11.0,
    sz: 3.0,
    color: '#efeae0',
    material: 'studs',
    roughness: 0.62,
  });
  addPart({
    name: 'ArchPillarRight',
    parentId: towerModel,
    x: 3.5,
    y: 7.4,
    z: -24,
    sx: 2.4,
    sy: 11.0,
    sz: 3.0,
    color: '#efeae0',
    material: 'studs',
    roughness: 0.62,
  });
  addPart({
    name: 'ArchTrimLeft',
    parentId: towerModel,
    x: -3.5,
    y: 12.1,
    z: -24,
    sx: 2.9,
    sy: 0.7,
    sz: 3.5,
    color: '#2f78d6',
    material: 'smooth_plastic',
    roughness: 0.32,
  });
  addPart({
    name: 'ArchTrimRight',
    parentId: towerModel,
    x: 3.5,
    y: 12.1,
    z: -24,
    sx: 2.9,
    sy: 0.7,
    sz: 3.5,
    color: '#2f78d6',
    material: 'smooth_plastic',
    roughness: 0.32,
  });
  addPart({
    name: 'ArchLintel',
    parentId: towerModel,
    x: 0,
    y: 13.75,
    z: -24,
    sx: 10.6,
    sy: 2.0,
    sz: 3.6,
    color: '#e5ddd0',
    material: 'concrete',
    roughness: 0.78,
  });
  addPart({
    name: 'TowerShaft',
    parentId: towerModel,
    x: 0,
    y: 18.25,
    z: -24,
    sx: 6.2,
    sy: 7.0,
    sz: 6.2,
    color: '#f3efe6',
    material: 'studs',
    roughness: 0.6,
  });
  addPart({
    name: 'TowerTerracottaBand',
    parentId: towerModel,
    x: 0,
    y: 22.1,
    z: -24,
    sx: 7.2,
    sy: 0.75,
    sz: 7.2,
    color: '#df5a47',
    material: 'smooth_plastic',
    roughness: 0.34,
  });
  const lanternFrameId = addPart({
    name: 'BeaconLanternGlass',
    parentId: towerModel,
    x: 0,
    y: 23.95,
    z: -24,
    sx: 4.5,
    sy: 2.9,
    sz: 4.5,
    color: '#a8d8ff',
    material: 'glass',
    roughness: 0.12,
    metalness: 0.1,
    transparency: 0.55,
    castShadow: false,
  });
  addAttachment('BeaconFlagAnchor', lanternFrameId, 'Custom', { x: 0, y: 1.5, z: 0 });
  addPart({
    name: 'BeaconCore',
    parentId: towerModel,
    x: 0,
    y: 23.95,
    z: -24,
    sx: 2.0,
    sy: 2.0,
    sz: 2.0,
    color: '#ffd166',
    material: 'neon',
    shape: 'sphere',
    roughness: 0.2,
    canCollide: false,
    castShadow: false,
  });
  addPart({
    name: 'TowerRoofLower',
    parentId: towerModel,
    x: 0,
    y: 25.85,
    z: -24,
    sx: 6.8,
    sy: 0.9,
    sz: 6.8,
    color: '#254f85',
    material: 'metal',
    roughness: 0.35,
    metalness: 0.65,
  });
  addPart({
    name: 'TowerRoofUpper',
    parentId: towerModel,
    x: 0,
    y: 26.9,
    z: -24,
    sx: 4.2,
    sy: 1.2,
    sz: 4.2,
    color: '#1d406b',
    material: 'metal',
    roughness: 0.32,
    metalness: 0.72,
  });
  addPart({
    name: 'TowerSpire',
    parentId: towerModel,
    x: 0,
    y: 29.0,
    z: -24,
    sx: 0.45,
    sy: 3.1,
    sz: 0.45,
    color: '#f2b33d',
    material: 'metal',
    shape: 'cylinder',
    roughness: 0.22,
    metalness: 0.85,
  });
  addScript(
    'BeaconGlowController',
    towerModel,
    'client',
    '-- Stage 8 sandbox placeholder: pulses beacon core intensity gently.',
  );

  // Wooden Gazebo Pavilion at (-14.5, 0, -4)
  const gazeboModel = addModel('WoodenGazebo', plazaFolder, ['shelter']);
  const gazeboDeckId = addPart({
    name: 'GazeboDeck',
    parentId: gazeboModel,
    x: -14.5,
    y: 0.25,
    z: -4,
    sx: 9.2,
    sy: 0.5,
    sz: 9.2,
    color: '#a87449',
    material: 'wood',
    roughness: 0.78,
  });
  setModelPrimary(gazeboModel, gazeboDeckId);
  const postOffsets: Array<[number, number]> = [
    [-3.7, -3.7],
    [3.7, -3.7],
    [-3.7, 3.7],
    [3.7, 3.7],
  ];
  postOffsets.forEach(([ox, oz], idx) => {
    addPart({
      name: `GazeboPost_${idx + 1}`,
      parentId: gazeboModel,
      x: -14.5 + ox,
      y: 2.8,
      z: -4 + oz,
      sx: 0.65,
      sy: 4.6,
      sz: 0.65,
      color: '#7f5534',
      material: 'wood',
      roughness: 0.8,
    });
  });
  addPart({
    name: 'GazeboRoofTier1',
    parentId: gazeboModel,
    x: -14.5,
    y: 5.38,
    z: -4,
    sx: 10.6,
    sy: 0.55,
    sz: 10.6,
    color: '#346670',
    material: 'smooth_plastic',
    roughness: 0.45,
  });
  addPart({
    name: 'GazeboRoofTier2',
    parentId: gazeboModel,
    x: -14.5,
    y: 6.02,
    z: -4,
    sx: 7.4,
    sy: 0.74,
    sz: 7.4,
    color: '#2a555e',
    material: 'smooth_plastic',
    roughness: 0.42,
  });
  addPart({
    name: 'GazeboRoofCap',
    parentId: gazeboModel,
    x: -14.5,
    y: 6.68,
    z: -4,
    sx: 3.4,
    sy: 0.6,
    sz: 3.4,
    color: '#f2b33d',
    material: 'metal',
    roughness: 0.28,
    metalness: 0.75,
  });
  // Bench inside gazebo
  addPart({
    name: 'GazeboBenchSeat',
    parentId: gazeboModel,
    x: -14.5,
    y: 1.05,
    z: -4,
    sx: 4.2,
    sy: 0.28,
    sz: 1.3,
    color: '#c48f5a',
    material: 'wood',
    roughness: 0.7,
  });
  addPart({
    name: 'GazeboBenchLegL',
    parentId: gazeboModel,
    x: -16.1,
    y: 0.72,
    z: -4,
    sx: 0.35,
    sy: 0.44,
    sz: 1.1,
    color: '#5a3f29',
    material: 'wood',
    roughness: 0.85,
  });
  addPart({
    name: 'GazeboBenchLegR',
    parentId: gazeboModel,
    x: -12.9,
    y: 0.72,
    z: -4,
    sx: 0.35,
    sy: 0.44,
    sz: 1.1,
    color: '#5a3f29',
    material: 'wood',
    roughness: 0.85,
  });

  // Shallow reflecting pool + stepping pads
  const poolModel = addModel('CourtyardPool', plazaFolder, ['water_feature']);
  addPart({
    name: 'PoolWater',
    parentId: poolModel,
    x: -9.5,
    y: 0.32,
    z: 8.5,
    sx: 7.4,
    sy: 0.14,
    sz: 6.4,
    color: '#3ba6d9',
    material: 'water',
    roughness: 0.08,
    metalness: 0.08,
    transparency: 0.42,
    canCollide: false,
    castShadow: false,
  });
  addPart({
    name: 'PoolRimN',
    parentId: poolModel,
    x: -9.5,
    y: 0.42,
    z: 5.05,
    sx: 8.4,
    sy: 0.36,
    sz: 0.5,
    color: '#cbc2b3',
    material: 'concrete',
  });
  addPart({
    name: 'PoolRimS',
    parentId: poolModel,
    x: -9.5,
    y: 0.42,
    z: 11.95,
    sx: 8.4,
    sy: 0.36,
    sz: 0.5,
    color: '#cbc2b3',
    material: 'concrete',
  });
  addPart({
    name: 'PoolRimW',
    parentId: poolModel,
    x: -13.45,
    y: 0.42,
    z: 8.5,
    sx: 0.5,
    sy: 0.36,
    sz: 6.4,
    color: '#cbc2b3',
    material: 'concrete',
  });
  addPart({
    name: 'PoolRimE',
    parentId: poolModel,
    x: -5.55,
    y: 0.42,
    z: 8.5,
    sx: 0.5,
    sy: 0.36,
    sz: 6.4,
    color: '#cbc2b3',
    material: 'concrete',
  });
  addPart({
    name: 'SteppingStone1',
    parentId: poolModel,
    x: -11.1,
    y: 0.42,
    z: 8.5,
    sx: 1.5,
    sy: 0.2,
    sz: 1.5,
    color: '#ded6c7',
    material: 'studs',
    shape: 'cylinder',
  });
  addPart({
    name: 'SteppingStone2',
    parentId: poolModel,
    x: -8.0,
    y: 0.42,
    z: 8.5,
    sx: 1.5,
    sy: 0.2,
    sz: 1.5,
    color: '#ded6c7',
    material: 'studs',
    shape: 'cylinder',
  });

  // Stepped Cray Box jump course (grounded pedestals + ascending platforms)
  const steps: Array<{ x: number; topY: number; z: number; sx: number; sz: number; color: string }> = [
    { x: 10.5, topY: 1.1, z: 5.5, sx: 3.8, sz: 3.8, color: '#df5a47' },
    { x: 12.2, topY: 1.9, z: 0.4, sx: 3.8, sz: 3.8, color: '#2f78d6' },
    { x: 11.4, topY: 2.75, z: -4.8, sx: 3.8, sz: 3.8, color: '#f2b33d' },
    { x: 8.8, topY: 3.6, z: -9.8, sx: 3.8, sz: 3.8, color: '#26a69a' },
    { x: 4.5, topY: 4.35, z: -13.6, sx: 5.4, sz: 4.8, color: '#b57f50' },
  ];
  steps.forEach((s, i) => {
    const height = i === 4 ? 0.55 : s.topY;
    const centerY = i === 4 ? s.topY - height / 2 : s.topY / 2;
    addPart({
      name: `JumpStep_${i + 1}`,
      parentId: parkourFolder,
      x: s.x,
      y: centerY,
      z: s.z,
      sx: s.sx,
      sy: height,
      sz: s.sz,
      color: s.color,
      material: i === 4 ? 'wood' : 'studs',
      roughness: i === 4 ? 0.72 : 0.45,
      tags: ['jump_course'],
    });
    if (i === 4) {
      // Twin grounded legs under the wood sky deck
      addPart({
        name: 'SkyDeckLegL',
        parentId: parkourFolder,
        x: s.x - 2.1,
        y: (s.topY - height) / 2,
        z: s.z,
        sx: 0.65,
        sy: s.topY - height,
        sz: 0.65,
        color: '#6f4c2f',
        material: 'wood',
        roughness: 0.85,
      });
      addPart({
        name: 'SkyDeckLegR',
        parentId: parkourFolder,
        x: s.x + 2.1,
        y: (s.topY - height) / 2,
        z: s.z,
        sx: 0.65,
        sy: s.topY - height,
        sz: 0.65,
        color: '#6f4c2f',
        material: 'wood',
        roughness: 0.85,
      });
    }
  });

  // Dynamic physics props (pushable cubes & rolling spheres)
  const crateColors = ['#df5a47', '#f2b33d', '#2f78d6', '#26a69a', '#ec7c36'];
  const cubePositions: Array<[number, number, number]> = [
    [-4.2, 0.9, -1.5],
    [-2.7, 0.9, -1.5],
    [-3.45, 2.25, -1.5],
    [4.4, 0.9, 2.4],
    [5.8, 0.9, 2.4],
  ];
  cubePositions.forEach(([px, py, pz], idx) => {
    addPart({
      name: `PlayCube_${idx + 1}`,
      parentId: propsFolder,
      x: px,
      y: py,
      z: pz,
      sx: 1.25,
      sy: 1.25,
      sz: 1.25,
      color: crateColors[idx % crateColors.length],
      material: 'studs',
      roughness: 0.38,
      anchored: false,
      canCollide: true,
      tags: ['dynamic_prop'],
    });
  });

  addPart({
    name: 'ToyBall_Coral',
    parentId: propsFolder,
    x: 2.2,
    y: 1.1,
    z: 4.5,
    sx: 1.2,
    sy: 1.2,
    sz: 1.2,
    color: '#ef5b4a',
    material: 'smooth_plastic',
    shape: 'sphere',
    roughness: 0.25,
    anchored: false,
    canCollide: true,
    tags: ['dynamic_prop'],
  });
  addPart({
    name: 'ToyBall_Cobalt',
    parentId: propsFolder,
    x: -2.4,
    y: 1.1,
    z: 5.0,
    sx: 1.1,
    sy: 1.1,
    sz: 1.1,
    color: '#3282e6',
    material: 'smooth_plastic',
    shape: 'sphere',
    roughness: 0.22,
    anchored: false,
    canCollide: true,
    tags: ['dynamic_prop'],
  });

  // Composite multi-part trees ringing the courtyard naturally
  const treeCoords: Array<[number, number, number]> = [
    [-22, 10, 1.05],
    [-24, -14, 1.18],
    [-19, -24, 0.95],
    [-12, -31, 1.1],
    [13, -30, 1.08],
    [22, -20, 1.22],
    [24, -2, 0.96],
    [21, 12, 1.12],
    [14, 24, 0.98],
    [-14, 24, 1.04],
    [-31, 22, 1.15],
    [32, 22, 1.2],
    [-32, -2, 1.06],
    [33, -10, 1.14],
  ];
  treeCoords.forEach(([tx, tz, scale], idx) => {
    const treeModel = addModel(`Tree_${idx + 1}`, natureFolder, ['foliage']);
    const trunkH = 4.2 * scale;
    const trunkId = addPart({
      name: 'Trunk',
      parentId: treeModel,
      x: tx,
      y: trunkH / 2,
      z: tz,
      sx: 1.05 * scale,
      sy: trunkH,
      sz: 1.05 * scale,
      color: '#795134',
      material: 'wood',
      shape: 'cylinder',
      roughness: 0.9,
      metalness: 0,
    });
    setModelPrimary(treeModel, trunkId);
    const leafColors = ['#468c44', '#529c4c', '#3d7d3c'];
    addPart({
      name: 'CanopyLower',
      parentId: treeModel,
      x: tx,
      y: trunkH + 0.9 * scale,
      z: tz,
      sx: 4.8 * scale,
      sy: 2.2 * scale,
      sz: 4.8 * scale,
      color: leafColors[idx % leafColors.length],
      material: 'grass',
      roughness: 0.82,
    });
    addPart({
      name: 'CanopyMid',
      parentId: treeModel,
      x: tx,
      y: trunkH + 2.5 * scale,
      z: tz,
      sx: 3.4 * scale,
      sy: 1.9 * scale,
      sz: 3.4 * scale,
      color: leafColors[(idx + 1) % leafColors.length],
      material: 'grass',
      roughness: 0.8,
    });
    addPart({
      name: 'CanopyTop',
      parentId: treeModel,
      x: tx,
      y: trunkH + 3.9 * scale,
      z: tz,
      sx: 1.9 * scale,
      sy: 1.3 * scale,
      sz: 1.9 * scale,
      color: '#63b058',
      material: 'grass',
      roughness: 0.78,
    });
  });

  // Top-level sample script entry (data only in Stage 1)
  addScript(
    'CourtyardBootstrap',
    scriptsFolder,
    'server',
    '-- Cray Box sample script stored in DataModel (execution arrives in Stage 8).',
  );

  // Validate invariants before returning
  const doc: PlaceDocument = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: 'cb100000-0000-4000-8000-000000000001',
    name: 'Sunlit Courtyard',
    description: 'Cray Box Stage 1 sample place with landmark beacon tower, gazebo, reflecting pool, jump course, and dynamic blocks.',
    environment: {
      skyTopColor: '#1f62bc',
      skyHorizonColor: '#a8d3f6',
      skyBottomColor: '#c4def3',
      fogColor: '#a8d3f6',
      fogNear: 52,
      fogFar: 170,
      exposure: 0.9,
      gravity: 26,
    },
    rootId,
    nodes,
  };

  return DataModel.fromDocument(doc).toDocument();
}
