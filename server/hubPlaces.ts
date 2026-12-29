import fs from 'node:fs';
import path from 'node:path';
import { DataModel } from '../src/scene-format/datamodel.ts';
import {
  SCENE_SCHEMA_VERSION,
  type FolderNode,
  type InstanceNode,
  type LightNode,
  type PartMaterial,
  type PartNode,
  type PartShape,
  type PlaceDocument,
  type SceneNode,
  type SpawnLocationNode,
} from '../src/scene-format/schema.ts';
import type { GameListing } from '../src/shared/hubSchemas.ts';
import {
  CREATOR_CRAY_ID,
  CREATOR_NADIA_ID,
  CREATOR_OMAR_ID,
  DEFAULT_GAME_OWNER_ID,
} from './catalogSeed.ts';

function makePlaceBuilder(prefix: string) {
  let seq = 1;
  const nextId = (): string => {
    const hex = seq.toString(16).padStart(12, '0');
    seq += 1;
    return `${prefix}-0000-4000-8000-${hex}`;
  };
  const nodes: SceneNode[] = [];

  const rootId = nextId();
  const root: InstanceNode = {
    id: rootId,
    className: 'Instance',
    name: 'Workspace',
    parentId: null,
    attributes: {},
    tags: ['root'],
  };
  nodes.push(root);

  const addFolder = (name: string, parentId = rootId): string => {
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

  const addPart = (spec: {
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
    tags?: string[];
  }): string => {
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
      roughness: spec.roughness ?? 0.62,
      metalness: spec.metalness ?? 0.05,
      transparency: spec.transparency ?? 0,
      anchored: spec.anchored ?? true,
      canCollide: spec.canCollide ?? true,
      castShadow: spec.castShadow ?? true,
      receiveShadow: true,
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
  ): void => {
    const node: LightNode = {
      id: nextId(),
      className: 'Light',
      name,
      parentId,
      lightType,
      color,
      groundColor: options?.groundColor,
      intensity,
      range: options?.range ?? 28,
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
  };

  const addSpawn = (
    name: string,
    parentId: string,
    x: number,
    y: number,
    z: number,
    color = '#f59e0b',
  ): void => {
    const spawn: SpawnLocationNode = {
      id: nextId(),
      className: 'SpawnLocation',
      name,
      parentId,
      position: { x, y, z },
      rotation: { x: 0, y: 0, z: 0 },
      size: { x: 5, y: 0.24, z: 5 },
      color,
      transparency: 0,
      canCollide: true,
      enabled: true,
      neutral: true,
      facingYaw: 0,
      attributes: {},
      tags: ['spawn'],
    };
    nodes.push(spawn);
  };

  return { rootId, nodes, addFolder, addPart, addLight, addSpawn };
}

export function buildSkyBridgePlace(): PlaceDocument {
  const b = makePlaceBuilder('cb200001');
  const lighting = b.addFolder('Lighting');
  const world = b.addFolder('SkyCourse');
  const deco = b.addFolder('Clouds');

  b.addLight('Sun', lighting, 'directional', { x: 24, y: 48, z: 20 }, '#fff4d6', 1.85, {
    castShadow: true,
  });
  b.addLight('SkyFill', lighting, 'hemisphere', { x: 0, y: 60, z: 0 }, '#93c5fd', 0.68, {
    groundColor: '#3b82f6',
  });

  // Safety lower deck so players can explore or climb back easily
  b.addPart({
    name: 'CloudFloor',
    parentId: world,
    x: 0,
    y: -1.5,
    z: -12,
    sx: 120,
    sy: 3,
    sz: 120,
    color: '#dbeafe',
    material: 'concrete',
    roughness: 0.9,
    castShadow: false,
  });

  // Starting island
  b.addPart({
    name: 'StartIsland',
    parentId: world,
    x: 0,
    y: 0.5,
    z: 10,
    sx: 12,
    sy: 1,
    sz: 12,
    color: '#f8fafc',
    material: 'studs',
  });
  b.addSpawn('SkySpawn', world, 0, 1.12, 10, '#f59e0b');

  // Ascending stepping bridge course
  const pads: Array<[number, number, number, number, number, string]> = [
    [0, 1.3, 1.5, 4.6, 3.6, '#38bdf8'],
    [-2.5, 2.0, -3.5, 4.2, 3.6, '#f59e0b'],
    [2.2, 2.7, -8.5, 4.2, 3.6, '#fb7185'],
    [0, 3.4, -14, 5.2, 4.2, '#2dd4bf'],
    [-3.2, 4.1, -19.5, 4.2, 3.6, '#a78bfa'],
    [2.6, 4.8, -24.5, 4.2, 3.6, '#facc15'],
  ];
  pads.forEach(([x, y, z, sx, sz, color], idx) => {
    b.addPart({
      name: `BridgePad_${idx + 1}`,
      parentId: world,
      x,
      y,
      z,
      sx,
      sy: 0.9,
      sz,
      color,
      material: 'studs',
      roughness: 0.38,
    });
    // Grounded support column
    b.addPart({
      name: `BridgePillar_${idx + 1}`,
      parentId: world,
      x,
      y: (y - 0.45) / 2,
      z,
      sx: 1.2,
      sy: Math.max(0.5, y - 0.45),
      sz: 1.2,
      color: '#cbd5e1',
      material: 'concrete',
    });
  });

  // Finish summit island + golden victory arch
  b.addPart({
    name: 'FinishIsland',
    parentId: world,
    x: 0,
    y: 5.4,
    z: -32,
    sx: 13,
    sy: 1.2,
    sz: 11,
    color: '#fef3c7',
    material: 'studs',
  });
  b.addPart({
    name: 'FinishPillarL',
    parentId: world,
    x: -3.5,
    y: 9.2,
    z: -32,
    sx: 1.4,
    sy: 6.4,
    sz: 1.4,
    color: '#f59e0b',
    material: 'metal',
    metalness: 0.75,
  });
  b.addPart({
    name: 'FinishPillarR',
    parentId: world,
    x: 3.5,
    y: 9.2,
    z: -32,
    sx: 1.4,
    sy: 6.4,
    sz: 1.4,
    color: '#f59e0b',
    material: 'metal',
    metalness: 0.75,
  });
  b.addPart({
    name: 'FinishBeam',
    parentId: world,
    x: 0,
    y: 12.6,
    z: -32,
    sx: 9.2,
    sy: 1.3,
    sz: 1.6,
    color: '#fde047',
    material: 'neon',
    canCollide: false,
  });
  // Support plinth under finish island
  b.addPart({
    name: 'FinishBase',
    parentId: world,
    x: 0,
    y: 2.4,
    z: -32,
    sx: 4,
    sy: 4.8,
    sz: 4,
    color: '#94a3b8',
    material: 'concrete',
  });

  // Floating decorative clouds
  const clouds: Array<[number, number, number, number]> = [
    [-20, 12, -10, 1.4],
    [22, 15, -18, 1.6],
    [-16, 17, -34, 1.2],
    [18, 9, 4, 1.1],
  ];
  clouds.forEach(([x, y, z, s], i) => {
    b.addPart({
      name: `Cloud_${i + 1}`,
      parentId: deco,
      x,
      y,
      z,
      sx: 7 * s,
      sy: 2.2 * s,
      sz: 4.2 * s,
      color: '#ffffff',
      material: 'smooth_plastic',
      roughness: 0.95,
      canCollide: false,
      castShadow: false,
    });
  });

  const doc: PlaceDocument = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: 'cb200001-0000-4000-8000-000000000099',
    name: 'Sky Bridge Obby',
    description: 'Elevated colorful obby parkour course leading to the golden finish arch.',
    environment: {
      skyTopColor: '#0284c7',
      skyHorizonColor: '#bae6fd',
      skyBottomColor: '#e0f2fe',
      fogColor: '#bae6fd',
      fogNear: 48,
      fogFar: 155,
      exposure: 0.95,
      gravity: 26,
    },
    rootId: b.rootId,
    nodes: b.nodes,
  };
  return DataModel.fromDocument(doc).toDocument();
}

export function buildLanternBazaarPlace(): PlaceDocument {
  const b = makePlaceBuilder('cb200002');
  const lighting = b.addFolder('Lighting');
  const market = b.addFolder('Bazaar');
  const props = b.addFolder('Props');

  b.addLight('DuskSun', lighting, 'directional', { x: -26, y: 30, z: 18 }, '#fdba74', 1.45, {
    castShadow: true,
  });
  b.addLight('DuskSky', lighting, 'hemisphere', { x: 0, y: 40, z: 0 }, '#818cf8', 0.62, {
    groundColor: '#7c2d12',
  });
  b.addLight('CenterLantern', lighting, 'point', { x: 0, y: 6.5, z: -4 }, '#fbbf24', 3.2, {
    range: 30,
  });

  // Warm sandstone courtyard ground
  b.addPart({
    name: 'SandstoneGround',
    parentId: market,
    x: 0,
    y: -1.5,
    z: 0,
    sx: 160,
    sy: 3,
    sz: 160,
    color: '#c29b70',
    material: 'concrete',
    roughness: 0.92,
    castShadow: false,
  });

  b.addPart({
    name: 'MarketPlaza',
    parentId: market,
    x: 0,
    y: 0.2,
    z: -2,
    sx: 34,
    sy: 0.4,
    sz: 34,
    color: '#d6b892',
    material: 'concrete',
    roughness: 0.88,
    castShadow: false,
  });

  b.addSpawn('BazaarSpawn', market, 0, 0.52, 10, '#f59e0b');

  // Four market stalls with colorful fabric awnings
  const stalls: Array<[number, number, string]> = [
    [-10, -4, '#dc2626'],
    [10, -4, '#0d9488'],
    [-10, -14, '#d97706'],
    [10, -14, '#2563eb'],
  ];
  stalls.forEach(([x, z, awning], i) => {
    b.addPart({
      name: `StallCounter_${i + 1}`,
      parentId: market,
      x,
      y: 1.0,
      z,
      sx: 6,
      sy: 1.2,
      sz: 2.6,
      color: '#7c4a26',
      material: 'wood',
    });
    b.addPart({
      name: `StallPostL_${i + 1}`,
      parentId: market,
      x: x - 2.6,
      y: 2.5,
      z,
      sx: 0.4,
      sy: 4.2,
      sz: 0.4,
      color: '#5a3519',
      material: 'wood',
    });
    b.addPart({
      name: `StallPostR_${i + 1}`,
      parentId: market,
      x: x + 2.6,
      y: 2.5,
      z,
      sx: 0.4,
      sy: 4.2,
      sz: 0.4,
      color: '#5a3519',
      material: 'wood',
    });
    b.addPart({
      name: `StallAwning_${i + 1}`,
      parentId: market,
      x,
      y: 4.7,
      z,
      sx: 6.8,
      sy: 0.45,
      sz: 4.2,
      color: awning,
      material: 'smooth_plastic',
    });
  });

  // Glowing lantern pillars flanking the main aisle
  const lanternPositions: Array<[number, number]> = [
    [-4.5, 4],
    [4.5, 4],
    [-4.5, -9],
    [4.5, -9],
  ];
  lanternPositions.forEach(([x, z], i) => {
    b.addPart({
      name: `LanternPillar_${i + 1}`,
      parentId: market,
      x,
      y: 2.5,
      z,
      sx: 0.7,
      sy: 4.2,
      sz: 0.7,
      color: '#451a03',
      material: 'wood',
    });
    b.addPart({
      name: `LanternGlow_${i + 1}`,
      parentId: market,
      x,
      y: 5.0,
      z,
      sx: 1.0,
      sy: 1.0,
      sz: 1.0,
      color: '#fde047',
      material: 'neon',
      shape: 'sphere',
      canCollide: false,
      castShadow: false,
    });
  });

  // Center fountain landmark
  b.addPart({
    name: 'FountainBasin',
    parentId: market,
    x: 0,
    y: 0.75,
    z: -9,
    sx: 5.2,
    sy: 0.7,
    sz: 5.2,
    color: '#9ca3af',
    material: 'concrete',
    shape: 'cylinder',
  });
  b.addPart({
    name: 'FountainWater',
    parentId: market,
    x: 0,
    y: 1.02,
    z: -9,
    sx: 4.4,
    sy: 0.2,
    sz: 4.4,
    color: '#38bdf8',
    material: 'water',
    shape: 'cylinder',
    transparency: 0.35,
    canCollide: false,
    castShadow: false,
  });
  b.addPart({
    name: 'FountainSpire',
    parentId: market,
    x: 0,
    y: 2.3,
    z: -9,
    sx: 1.2,
    sy: 2.4,
    sz: 1.2,
    color: '#e5e7eb',
    material: 'concrete',
    shape: 'cylinder',
  });
  b.addPart({
    name: 'FountainOrb',
    parentId: props,
    x: 0,
    y: 3.9,
    z: -9,
    sx: 1.1,
    sy: 1.1,
    sz: 1.1,
    color: '#fbbf24',
    material: 'neon',
    shape: 'sphere',
    canCollide: false,
    castShadow: false,
  });

  // Interactive market crates
  b.addPart({
    name: 'CrateA',
    parentId: props,
    x: 2.8,
    y: 1.0,
    z: 2.5,
    sx: 1.2,
    sy: 1.2,
    sz: 1.2,
    color: '#b45309',
    material: 'wood',
    anchored: false,
  });
  b.addPart({
    name: 'CrateB',
    parentId: props,
    x: -2.8,
    y: 1.0,
    z: 2.5,
    sx: 1.2,
    sy: 1.2,
    sz: 1.2,
    color: '#9a3412',
    material: 'wood',
    anchored: false,
  });

  const doc: PlaceDocument = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: 'cb200002-0000-4000-8000-000000000099',
    name: 'Lantern Bazaar',
    description: 'Warm dusk market square with colorful awnings, lantern pillars, and central fountain.',
    environment: {
      skyTopColor: '#312e81',
      skyHorizonColor: '#fb923c',
      skyBottomColor: '#fed7aa',
      fogColor: '#fdba74',
      fogNear: 40,
      fogFar: 130,
      exposure: 0.92,
      gravity: 26,
    },
    rootId: b.rootId,
    nodes: b.nodes,
  };
  return DataModel.fromDocument(doc).toDocument();
}

export function buildPrismArenaPlace(): PlaceDocument {
  const b = makePlaceBuilder('cb200003');
  const lighting = b.addFolder('Lighting');
  const arena = b.addFolder('Arena');
  const props = b.addFolder('PhysicsBalls');

  b.addLight('ArenaKey', lighting, 'directional', { x: 20, y: 40, z: 22 }, '#ecfeff', 1.75, {
    castShadow: true,
  });
  b.addLight('ArenaFill', lighting, 'hemisphere', { x: 0, y: 45, z: 0 }, '#67e8f9', 0.65, {
    groundColor: '#1e293b',
  });

  b.addPart({
    name: 'ArenaFloor',
    parentId: arena,
    x: 0,
    y: -1.5,
    z: 0,
    sx: 120,
    sy: 3,
    sz: 120,
    color: '#1e293b',
    material: 'concrete',
    roughness: 0.82,
    castShadow: false,
  });

  b.addPart({
    name: 'ArenaGridDeck',
    parentId: arena,
    x: 0,
    y: 0.15,
    z: 0,
    sx: 38,
    sy: 0.3,
    sz: 38,
    color: '#334155',
    material: 'studs',
    roughness: 0.55,
    castShadow: false,
  });

  b.addSpawn('ArenaSpawn', arena, 0, 0.42, 12, '#14b8a6');

  // Four glowing perimeter walls
  const walls: Array<[number, number, number, number, string]> = [
    [0, -19, 38, 1.2, '#06b6d4'],
    [0, 19, 38, 1.2, '#f43f5e'],
    [-19, 0, 1.2, 38, '#2dd4bf'],
    [19, 0, 1.2, 38, '#f59e0b'],
  ];
  walls.forEach(([x, z, sx, sz, color], i) => {
    b.addPart({
      name: `ArenaWall_${i + 1}`,
      parentId: arena,
      x,
      y: 1.6,
      z,
      sx,
      sy: 2.6,
      sz,
      color,
      material: 'smooth_plastic',
    });
  });

  // Symmetrical center bridge deck & cover blocks
  b.addPart({
    name: 'CenterDeck',
    parentId: arena,
    x: 0,
    y: 2.2,
    z: -2,
    sx: 9,
    sy: 0.7,
    sz: 9,
    color: '#0f766e',
    material: 'studs',
  });
  b.addPart({
    name: 'CenterPillar',
    parentId: arena,
    x: 0,
    y: 1.0,
    z: -2,
    sx: 3.4,
    sy: 1.7,
    sz: 3.4,
    color: '#0f172a',
    material: 'metal',
    metalness: 0.75,
  });
  b.addPart({
    name: 'CenterBeacon',
    parentId: arena,
    x: 0,
    y: 4.1,
    z: -2,
    sx: 1.6,
    sy: 1.6,
    sz: 1.6,
    color: '#5eead4',
    material: 'neon',
    shape: 'sphere',
    canCollide: false,
    castShadow: false,
  });

  // Side ramps
  b.addPart({
    name: 'RampWest',
    parentId: arena,
    x: -7.5,
    y: 1.1,
    z: -2,
    sx: 7,
    sy: 0.5,
    sz: 4.2,
    rz: 0.34,
    color: '#f43f5e',
    material: 'studs',
  });
  b.addPart({
    name: 'RampEast',
    parentId: arena,
    x: 7.5,
    y: 1.1,
    z: -2,
    sx: 7,
    sy: 0.5,
    sz: 4.2,
    rz: -0.34,
    color: '#06b6d4',
    material: 'studs',
  });

  // Dynamic spheres & cubes for physics fun
  const balls: Array<[number, number, string]> = [
    [-6, 6, '#f43f5e'],
    [6, 6, '#38bdf8'],
    [-6, -10, '#facc15'],
    [6, -10, '#2dd4bf'],
  ];
  balls.forEach(([x, z, color], i) => {
    b.addPart({
      name: `ArenaBall_${i + 1}`,
      parentId: props,
      x,
      y: 1.4,
      z,
      sx: 1.6,
      sy: 1.6,
      sz: 1.6,
      color,
      material: 'smooth_plastic',
      shape: 'sphere',
      anchored: false,
    });
  });

  const doc: PlaceDocument = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: 'cb200003-0000-4000-8000-000000000099',
    name: 'Prism Arena',
    description: 'Symmetrical teal & coral physics playground arena with ramps and center beacon.',
    environment: {
      skyTopColor: '#0f172a',
      skyHorizonColor: '#164e63',
      skyBottomColor: '#1e293b',
      fogColor: '#164e63',
      fogNear: 46,
      fogFar: 140,
      exposure: 1.0,
      gravity: 26,
    },
    rootId: b.rootId,
    nodes: b.nodes,
  };
  return DataModel.fromDocument(doc).toDocument();
}

interface HubGameEntry {
  listing: GameListing;
  placeJson: string;
}

export class HubRegistry {
  private readonly entries = new Map<string, HubGameEntry>();

  constructor() {
    const courtyardJson = fs.readFileSync(
      path.resolve(process.cwd(), 'src/scene-format/place.json'),
      'utf8',
    );
    const now = Date.now();

    const seeds: Array<{ listing: GameListing; placeJson: string }> = [
      {
        listing: {
          id: 'sunlit-courtyard',
          titleAr: 'الساحة المشمسة',
          titleEn: 'Sunlit Courtyard',
          descriptionAr:
            'ساحة اجتماعية مشمسة تضم برج المنارة، شرفة خشبية، بركة عاكسة، ومسار قفز مع مكعبات فيزيائية تفاعلية.',
          genre: 'hangout',
          genreLabelAr: 'تجمع اجتماعي',
          creatorId: DEFAULT_GAME_OWNER_ID,
          creatorName: 'فريق Cray Box',
          maxPlayers: 24,
          visibility: 'public',
          visitCount: 1420,
          activePlayers: 0,
          version: '1.0.0',
          thumbnailTheme: 'courtyard',
          accentHex: '#f59e0b',
          gamePassIds: ['vip_courtyard_pass', 'sprint_boost_pass'],
          tags: ['ساحة', 'اجتماعي', 'فيزياء', 'courtyard'],
          updatedAtMs: now,
        },
        placeJson: courtyardJson,
      },
      {
        listing: {
          id: 'sky-bridge-obby',
          titleAr: 'جسر السماء',
          titleEn: 'Sky Bridge Obby',
          descriptionAr:
            'تحدي قفز مرتفع بين المنصات الملونة فوق السحب وصولاً إلى قوس الفوز الذهبي مع أصدقائك.',
          genre: 'obby',
          genreLabelAr: 'باركور وأوبي',
          creatorId: CREATOR_NADIA_ID,
          creatorName: 'نادية · استوديو الأفق',
          maxPlayers: 20,
          visibility: 'public',
          visitCount: 2890,
          activePlayers: 0,
          version: '1.0.0',
          thumbnailTheme: 'skybridge',
          accentHex: '#38bdf8',
          gamePassIds: ['sprint_boost_pass'],
          tags: ['قفز', 'باركور', 'أوبي', 'obby', 'sky'],
          updatedAtMs: now,
        },
        placeJson: JSON.stringify(buildSkyBridgePlace()),
      },
      {
        listing: {
          id: 'lantern-bazaar',
          titleAr: 'سوق الفوانيس',
          titleEn: 'Lantern Bazaar',
          descriptionAr:
            'سوق مسائي دافئ تتلألأ فيه الفوانيس المعلقة حول نافورة حجرية وأكشاك ملونة للاستكشاف والدردشة.',
          genre: 'showcase',
          genreLabelAr: 'استكشاف وعرض',
          creatorId: CREATOR_OMAR_ID,
          creatorName: 'عمر · ورشة البكسل',
          maxPlayers: 28,
          visibility: 'public',
          visitCount: 960,
          activePlayers: 0,
          version: '1.0.0',
          thumbnailTheme: 'bazaar',
          accentHex: '#fb923c',
          gamePassIds: [],
          tags: ['سوق', 'فوانيس', 'مساء', 'bazaar'],
          updatedAtMs: now,
        },
        placeJson: JSON.stringify(buildLanternBazaarPlace()),
      },
      {
        listing: {
          id: 'prism-arena',
          titleAr: 'ساحة المنشور',
          titleEn: 'Prism Arena',
          descriptionAr:
            'حلبة فيزيائية متماثلة بمنحدرات مزدوجة وكرات متدحرجة ومنصة مركزية مضيئة لتحدي الأصدقاء.',
          genre: 'arena',
          genreLabelAr: 'حلبة تفاعلية',
          creatorId: CREATOR_CRAY_ID,
          creatorName: 'فريق Cray Box',
          maxPlayers: 16,
          visibility: 'public',
          visitCount: 1755,
          activePlayers: 0,
          version: '1.0.0',
          thumbnailTheme: 'arena',
          accentHex: '#2dd4bf',
          gamePassIds: ['vip_courtyard_pass'],
          tags: ['حلبة', 'تحدي', 'فيزياء', 'arena'],
          updatedAtMs: now,
        },
        placeJson: JSON.stringify(buildPrismArenaPlace()),
      },
    ];

    for (const seed of seeds) {
      this.entries.set(seed.listing.id, seed);
    }
  }

  public hasGame(gameId: string): boolean {
    return this.entries.has(gameId);
  }

  public getListing(gameId: string, livePlayerCount = 0): GameListing | null {
    const entry = this.entries.get(gameId);
    if (!entry) return null;
    return {
      ...entry.listing,
      activePlayers: livePlayerCount,
    };
  }

  public listListings(liveCountsByGame: Map<string, number>): GameListing[] {
    return Array.from(this.entries.values()).map((entry) => ({
      ...entry.listing,
      activePlayers: liveCountsByGame.get(entry.listing.id) ?? 0,
    }));
  }

  public getPlaceJson(gameId: string): string | null {
    return this.entries.get(gameId)?.placeJson ?? null;
  }

  public incrementVisit(gameId: string): number {
    const entry = this.entries.get(gameId);
    if (!entry) return 0;
    entry.listing.visitCount += 1;
    entry.listing.updatedAtMs = Date.now();
    return entry.listing.visitCount;
  }

  public upsertPublishedGame(listing: GameListing, placeJson: string): void {
    const existing = this.entries.get(listing.id);
    this.entries.set(listing.id, {
      listing: {
        ...listing,
        visitCount: existing ? Math.max(existing.listing.visitCount, listing.visitCount) : listing.visitCount,
      },
      placeJson,
    });
  }
}
