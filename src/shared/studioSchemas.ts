import { z } from 'zod';
import { DataModel, SceneFormatError } from '../scene-format/datamodel.ts';
import {
  SCENE_SCHEMA_VERSION,
  type FolderNode,
  type InstanceNode,
  type LightNode,
  type NodeClassName,
  type PartNode,
  type PlaceDocument,
  type SceneNode,
  type ScriptNode,
  type SpawnLocationNode,
} from '../scene-format/schema.ts';
import { GameGenreSchema, GameVisibilitySchema } from './hubSchemas.ts';
import { SAFE_ID_PATTERN } from './mpProtocol.ts';

export const STUDIO_MAX_NODES = 2500;
export const STUDIO_HISTORY_LIMIT = 60;

export const StudioPlaceMetaSchema = z.object({
  placeId: z.string().regex(SAFE_ID_PATTERN),
  slug: z.string().regex(SAFE_ID_PATTERN),
  titleAr: z.string().trim().min(2).max(60),
  titleEn: z.string().trim().min(2).max(60),
  descriptionAr: z.string().trim().min(2).max(300),
  genre: GameGenreSchema,
  maxPlayers: z.number().int().min(1).max(100),
  visibility: GameVisibilitySchema,
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ownerId: z.string().min(2).max(128),
  ownerName: z.string().min(1).max(60),
  latestVersionNumber: z.number().int().min(0),
  latestVersionLabel: z.string().nullable(),
  publishedGameId: z.string().nullable(),
  createdAtMs: z.number().int().nonnegative(),
  updatedAtMs: z.number().int().nonnegative(),
});
export type StudioPlaceMeta = z.infer<typeof StudioPlaceMetaSchema>;

export const PublishedVersionSchema = z.object({
  versionNumber: z.number().int().min(1),
  versionLabel: z.string().min(1).max(24),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  nodeCount: z.number().int().min(1),
  partCount: z.number().int().min(0),
  scriptCount: z.number().int().min(0),
  strippedPropertiesCount: z.number().int().min(0),
  changelogAr: z.string().max(200),
  publishedBy: z.string().min(2).max(128),
  publishedAtMs: z.number().int().nonnegative(),
});
export type PublishedVersion = z.infer<typeof PublishedVersionSchema>;

export interface StudioPlaceBundle {
  meta: StudioPlaceMeta;
  draft: PlaceDocument;
  versions: PublishedVersion[];
}

export const CreateStudioPlaceRequestSchema = z.object({
  ownerId: z.string().regex(/^[a-zA-Z0-9_-]{3,128}$/),
  ownerName: z.string().trim().min(1).max(60),
  titleAr: z.string().trim().min(2).max(60),
  titleEn: z.string().trim().min(2).max(60).optional(),
  descriptionAr: z.string().trim().min(2).max(300).optional(),
  genre: GameGenreSchema.default('hangout'),
  maxPlayers: z.number().int().min(1).max(100).default(20),
  visibility: GameVisibilitySchema.default('public'),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f59e0b'),
});
export type CreateStudioPlaceRequest = z.infer<typeof CreateStudioPlaceRequestSchema>;

export const SaveDraftRequestSchema = z.object({
  ownerId: z.string().regex(/^[a-zA-Z0-9_-]{3,128}$/),
  titleAr: z.string().trim().min(2).max(60).optional(),
  titleEn: z.string().trim().min(2).max(60).optional(),
  descriptionAr: z.string().trim().min(2).max(300).optional(),
  genre: GameGenreSchema.optional(),
  maxPlayers: z.number().int().min(1).max(100).optional(),
  visibility: GameVisibilitySchema.optional(),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  rawDocument: z.unknown(),
});
export type SaveDraftRequest = z.infer<typeof SaveDraftRequestSchema>;

export const PublishPlaceRequestSchema = z.object({
  ownerId: z.string().regex(/^[a-zA-Z0-9_-]{3,128}$/),
  changelogAr: z.string().trim().max(200).default('إصدار من الاستوديو'),
  visibility: GameVisibilitySchema.optional(),
  rawDocument: z.unknown(),
});
export type PublishPlaceRequest = z.infer<typeof PublishPlaceRequestSchema>;

export const ALLOWED_DOC_KEYS: ReadonlySet<string> = new Set([
  'schemaVersion',
  'id',
  'name',
  'description',
  'environment',
  'rootId',
  'nodes',
]);

export const ALLOWED_ENV_KEYS: ReadonlySet<string> = new Set([
  'skyTopColor',
  'skyHorizonColor',
  'skyBottomColor',
  'fogColor',
  'fogNear',
  'fogFar',
  'exposure',
  'gravity',
]);

const BASE_NODE_ALLOWED = ['id', 'className', 'name', 'parentId', 'attributes', 'tags'];

export const ALLOWED_NODE_KEYS: Record<NodeClassName, ReadonlySet<string>> = {
  Instance: new Set(BASE_NODE_ALLOWED),
  Folder: new Set(BASE_NODE_ALLOWED),
  Model: new Set([...BASE_NODE_ALLOWED, 'primaryPartId']),
  Part: new Set([
    ...BASE_NODE_ALLOWED,
    'shape',
    'position',
    'rotation',
    'size',
    'color',
    'material',
    'roughness',
    'metalness',
    'transparency',
    'anchored',
    'canCollide',
    'castShadow',
    'receiveShadow',
  ]),
  SpawnLocation: new Set([
    ...BASE_NODE_ALLOWED,
    'position',
    'rotation',
    'size',
    'color',
    'transparency',
    'canCollide',
    'enabled',
    'neutral',
    'facingYaw',
  ]),
  Light: new Set([
    ...BASE_NODE_ALLOWED,
    'lightType',
    'color',
    'groundColor',
    'intensity',
    'range',
    'angle',
    'penumbra',
    'position',
    'rotation',
    'castShadow',
    'enabled',
  ]),
  Attachment: new Set([...BASE_NODE_ALLOWED, 'attachmentPoint', 'position', 'rotation']),
  Script: new Set([...BASE_NODE_ALLOWED, 'scriptType', 'source', 'enabled']),
};

export interface SanitizeResultOk {
  ok: true;
  doc: PlaceDocument;
  canonicalJson: string;
  strippedKeys: string[];
  strippedCount: number;
  nodeCount: number;
  partCount: number;
  scriptCount: number;
}

export interface SanitizeResultErr {
  ok: false;
  code: 'INVALID_PAYLOAD' | 'INVALID_CLASS' | 'TOO_MANY_NODES' | 'MISSING_SPAWN' | 'SCHEMA_ERROR';
  error: string;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function stripObjectKeys(
  raw: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  prefix: string,
  strippedKeys: string[],
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      strippedKeys.push(`${prefix}.${key}`);
      continue;
    }
    if (!allowed.has(key)) {
      strippedKeys.push(`${prefix}.${key}`);
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export function sanitizeAndStripPlaceDocument(rawInput: unknown): SanitizeResultOk | SanitizeResultErr {
  if (!isPlainObject(rawInput)) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      error: 'يجب أن يكون مستند المشهد كائن JSON صالحاً.',
    };
  }

  const strippedKeys: string[] = [];
  const cleanDoc = stripObjectKeys(rawInput, ALLOWED_DOC_KEYS, 'doc', strippedKeys);

  if (!isPlainObject(cleanDoc.environment)) {
    return {
      ok: false,
      code: 'SCHEMA_ERROR',
      error: 'إعدادات البيئة والإضاءة مفقودة أو غير صالحة.',
    };
  }
  cleanDoc.environment = stripObjectKeys(cleanDoc.environment, ALLOWED_ENV_KEYS, 'env', strippedKeys);

  if (!Array.isArray(cleanDoc.nodes)) {
    return {
      ok: false,
      code: 'SCHEMA_ERROR',
      error: 'قائمة العقد (nodes) يجب أن تكون مصفوفة.',
    };
  }
  if (cleanDoc.nodes.length > STUDIO_MAX_NODES) {
    return {
      ok: false,
      code: 'TOO_MANY_NODES',
      error: `يتجاوز المشهد الحد الأقصى المسموح (${STUDIO_MAX_NODES} عقدة).`,
    };
  }

  const cleanNodes: unknown[] = [];
  for (let i = 0; i < cleanDoc.nodes.length; i++) {
    const rawNode = cleanDoc.nodes[i];
    if (!isPlainObject(rawNode)) {
      return {
        ok: false,
        code: 'SCHEMA_ERROR',
        error: `العقدة رقم ${i + 1} ليست كائناً صالحاً.`,
      };
    }
    const cls = rawNode.className;
    if (typeof cls !== 'string' || !(cls in ALLOWED_NODE_KEYS)) {
      return {
        ok: false,
        code: 'INVALID_CLASS',
        error: `نوع العقدة غير مصرح به: ${String(cls)}`,
      };
    }
    const allowedSet = ALLOWED_NODE_KEYS[cls as NodeClassName];
    cleanNodes.push(stripObjectKeys(rawNode, allowedSet, `node[${i}]`, strippedKeys));
  }
  cleanDoc.nodes = cleanNodes;

  let model: DataModel;
  try {
    model = DataModel.fromDocument(cleanDoc as unknown as PlaceDocument);
  } catch (err) {
    const msg =
      err instanceof SceneFormatError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'فشل التحقق من بنية المشهد.';
    return {
      ok: false,
      code: 'SCHEMA_ERROR',
      error: msg,
    };
  }

  const enabledSpawns = model.getSpawnLocations().filter((s) => s.enabled);
  if (enabledSpawns.length === 0) {
    return {
      ok: false,
      code: 'MISSING_SPAWN',
      error: 'يجب أن يحتوي المشهد على نقطة ظهور (SpawnLocation) واحدة مفعلة على الأقل.',
    };
  }

  const doc = model.toDocument();
  let partCount = 0;
  let scriptCount = 0;
  for (const node of doc.nodes) {
    if (node.className === 'Part') partCount++;
    else if (node.className === 'Script') scriptCount++;
  }

  return {
    ok: true,
    doc,
    canonicalJson: JSON.stringify(doc),
    strippedKeys,
    strippedCount: strippedKeys.length,
    nodeCount: doc.nodes.length,
    partCount,
    scriptCount,
  };
}

export class HistoryStack<T> {
  private readonly past: T[] = [];
  private readonly future: T[] = [];
  private present: T;

  constructor(
    initial: T,
    private readonly limit = STUDIO_HISTORY_LIMIT,
  ) {
    this.present = structuredClone(initial);
  }

  public current(): T {
    return structuredClone(this.present);
  }

  public canUndo(): boolean {
    return this.past.length > 0;
  }

  public canRedo(): boolean {
    return this.future.length > 0;
  }

  public depth(): { undo: number; redo: number } {
    return { undo: this.past.length, redo: this.future.length };
  }

  public push(next: T): void {
    this.past.push(this.present);
    if (this.past.length > this.limit) {
      this.past.shift();
    }
    this.present = structuredClone(next);
    this.future.length = 0;
  }

  public undo(): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.present);
    this.present = prev;
    return structuredClone(this.present);
  }

  public redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.present);
    this.present = next;
    return structuredClone(this.present);
  }

  public reset(initial: T): void {
    this.past.length = 0;
    this.future.length = 0;
    this.present = structuredClone(initial);
  }
}

export interface QueuedLatencyItem<T> {
  deliverAtMs: number;
  seq: number;
  item: T;
}

export class LatencyQueue<T> {
  private readonly items: QueuedLatencyItem<T>[] = [];
  private seqCounter = 0;
  private deliveredTotal = 0;

  public schedule(item: T, latencyMs: number, nowMs: number): number {
    const safeLatency = Math.max(0, Math.min(2000, latencyMs));
    const deliverAtMs = nowMs + safeLatency;
    this.items.push({
      deliverAtMs,
      seq: this.seqCounter++,
      item,
    });
    return deliverAtMs;
  }

  public flushReady(nowMs: number): T[] {
    if (this.items.length === 0) return [];
    const ready: QueuedLatencyItem<T>[] = [];
    const pending: QueuedLatencyItem<T>[] = [];
    for (const entry of this.items) {
      if (entry.deliverAtMs <= nowMs) {
        ready.push(entry);
      } else {
        pending.push(entry);
      }
    }
    this.items.length = 0;
    this.items.push(...pending);
    ready.sort((a, b) => a.deliverAtMs - b.deliverAtMs || a.seq - b.seq);
    this.deliveredTotal += ready.length;
    return ready.map((r) => r.item);
  }

  public pendingCount(): number {
    return this.items.length;
  }

  public flushedCount(): number {
    return this.deliveredTotal;
  }

  public reset(): void {
    this.items.length = 0;
    this.seqCounter = 0;
    this.deliveredTotal = 0;
  }
}

export type TerrainBrushKind =
  | 'meadow_hill'
  | 'sand_dune'
  | 'stone_mesa'
  | 'water_pond'
  | 'brick_path';

export function buildSlugFromTitle(titleEn: string, fallbackSuffix: string): string {
  const normalized = titleEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = fallbackSuffix.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || 'place';
  const combined = normalized ? `${normalized}-${suffix}` : `studio-${suffix}`;
  return combined.slice(0, 60);
}

export function makeNodeUuid(seedHex: string, seq: number): string {
  const prefix = seedHex.replace(/[^a-f0-9]/gi, '').toLowerCase().padEnd(8, '0').slice(0, 8);
  const tail = seq.toString(16).padStart(12, '0').slice(-12);
  return `${prefix}-1000-4000-8000-${tail}`;
}

export function createUuidClient(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const seg = (len: number) =>
    Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${seg(8)}-${seg(4)}-4${seg(3)}-8${seg(3)}-${seg(12)}`;
}

export function buildTerrainStampNodes(
  brush: TerrainBrushKind,
  parentId: string,
  centerX: number,
  centerY: number,
  centerZ: number,
): PartNode[] {
  const cx = Math.round(centerX * 2) / 2;
  const cy = Math.round(centerY * 2) / 2;
  const cz = Math.round(centerZ * 2) / 2;

  const mkPart = (
    name: string,
    dx: number,
    dy: number,
    dz: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    material: PartNode['material'],
    shape: PartNode['shape'] = 'box',
    extra?: Partial<PartNode>,
  ): PartNode => ({
    id: createUuidClient(),
    className: 'Part',
    name,
    parentId,
    shape,
    position: { x: cx + dx, y: cy + dy, z: cz + dz },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: sx, y: sy, z: sz },
    color,
    material,
    roughness: 0.72,
    metalness: 0.04,
    transparency: extra?.transparency ?? 0,
    anchored: true,
    canCollide: extra?.canCollide ?? true,
    castShadow: extra?.castShadow ?? true,
    receiveShadow: true,
    attributes: { terrainBrush: brush },
    tags: ['terrain'],
  });

  switch (brush) {
    case 'meadow_hill':
      return [
        mkPart('MeadowBase', 0, 0.7, 0, 10, 1.4, 10, '#4d7c0f', 'grass'),
        mkPart('MeadowTerrace', 0.4, 1.85, -0.3, 6.2, 1.0, 6.2, '#65a30d', 'grass'),
        mkPart('MeadowCrown', 0.4, 2.7, -0.3, 3.2, 0.8, 3.2, '#84cc16', 'grass'),
      ];
    case 'sand_dune':
      return [
        mkPart('SandDuneBase', 0, 0.65, 0, 11, 1.3, 9, '#e7c98e', 'concrete'),
        mkPart('SandDuneRidge', 0.8, 1.55, 0, 6.5, 0.9, 5.5, '#f1dca7', 'concrete'),
      ];
    case 'stone_mesa':
      return [
        mkPart('StoneMesaSlab', 0, 1.4, 0, 9, 2.8, 9, '#78716c', 'concrete'),
        mkPart('StoneMesaCap', 0, 3.1, 0, 6.5, 0.7, 6.5, '#a8a29e', 'concrete'),
      ];
    case 'water_pond':
      return [
        mkPart('PondRimNorth', 0, 0.35, -4.4, 9.6, 0.7, 0.9, '#94a3b8', 'concrete'),
        mkPart('PondRimSouth', 0, 0.35, 4.4, 9.6, 0.7, 0.9, '#94a3b8', 'concrete'),
        mkPart('PondWater', 0, 0.28, 0, 8.8, 0.35, 8.0, '#38bdf8', 'water', 'box', {
          transparency: 0.32,
          canCollide: false,
          castShadow: false,
        }),
      ];
    case 'brick_path':
      return [
        mkPart('StonePathTile_1', 0, 0.22, 0, 3.6, 0.44, 3.6, '#cbd5e1', 'concrete'),
        mkPart('StonePathTile_2', 0, 0.22, -4.2, 3.6, 0.44, 3.6, '#e2e8f0', 'concrete'),
        mkPart('StonePathTile_3', 0, 0.22, -8.4, 3.6, 0.44, 3.6, '#cbd5e1', 'concrete'),
      ];
  }
}

export function createStarterStudioPlace(
  seedHex: string,
  placeName: string,
  descriptionAr: string,
): PlaceDocument {
  let seq = 1;
  const nextId = () => makeNodeUuid(seedHex, seq++);
  const rootId = nextId();
  const lightingId = nextId();
  const terrainId = nextId();
  const structuresId = nextId();
  const scriptsId = nextId();

  const root: InstanceNode = {
    id: rootId,
    className: 'Instance',
    name: 'Workspace',
    parentId: null,
    attributes: {},
    tags: ['root'],
  };

  const lightingFolder: FolderNode = {
    id: lightingId,
    className: 'Folder',
    name: 'Lighting',
    parentId: rootId,
    attributes: {},
    tags: [],
  };
  const terrainFolder: FolderNode = {
    id: terrainId,
    className: 'Folder',
    name: 'Terrain',
    parentId: rootId,
    attributes: {},
    tags: [],
  };
  const structuresFolder: FolderNode = {
    id: structuresId,
    className: 'Folder',
    name: 'Structures',
    parentId: rootId,
    attributes: {},
    tags: [],
  };
  const scriptsFolder: FolderNode = {
    id: scriptsId,
    className: 'Folder',
    name: 'Scripts',
    parentId: rootId,
    attributes: {},
    tags: [],
  };

  const sun: LightNode = {
    id: nextId(),
    className: 'Light',
    name: 'SunLight',
    parentId: lightingId,
    lightType: 'directional',
    color: '#fff6e3',
    intensity: 1.75,
    range: 120,
    angle: 0.65,
    penumbra: 0.35,
    position: { x: 26, y: 46, z: 22 },
    rotation: { x: 0, y: 0, z: 0 },
    castShadow: true,
    enabled: true,
    attributes: {},
    tags: [],
  };

  const skyFill: LightNode = {
    id: nextId(),
    className: 'Light',
    name: 'SkyAmbient',
    parentId: lightingId,
    lightType: 'hemisphere',
    color: '#93c5fd',
    groundColor: '#4d7c0f',
    intensity: 0.68,
    range: 120,
    angle: 0.6,
    penumbra: 0.35,
    position: { x: 0, y: 50, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    castShadow: false,
    enabled: true,
    attributes: {},
    tags: [],
  };

  const mkPart = (
    name: string,
    parentId: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    material: PartNode['material'],
    shape: PartNode['shape'] = 'box',
    anchored = true,
  ): PartNode => ({
    id: nextId(),
    className: 'Part',
    name,
    parentId,
    shape,
    position: { x, y, z },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: sx, y: sy, z: sz },
    color,
    material,
    roughness: 0.62,
    metalness: material === 'metal' ? 0.72 : 0.06,
    transparency: 0,
    anchored,
    canCollide: true,
    castShadow: true,
    receiveShadow: true,
    attributes: {},
    tags: [],
  });

  const spawn: SpawnLocationNode = {
    id: nextId(),
    className: 'SpawnLocation',
    name: 'StartSpawn',
    parentId: structuresId,
    position: { x: 0, y: 0.34, z: 10 },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: 5, y: 0.24, z: 5 },
    color: '#f59e0b',
    transparency: 0,
    canCollide: true,
    enabled: true,
    neutral: true,
    facingYaw: 0,
    attributes: {},
    tags: ['spawn'],
  };

  const starterScript: ScriptNode = {
    id: nextId(),
    className: 'Script',
    name: 'WelcomeController',
    parentId: scriptsId,
    scriptType: 'server',
    enabled: true,
    source: [
      '// Cray Box Place Script (sandbox-ready metadata for Stage 8)',
      'const PLACE_TITLE = ' + JSON.stringify(placeName) + ';',
      '',
      'export function onPlayerJoined(player) {',
      '  console.log(`[${PLACE_TITLE}] Player joined:`, player.displayName);',
      '}',
      '',
      'export function onPartTouched(partName, player) {',
      '  if (partName === "VictoryOrb") {',
      '    return { rewardCoins: 10 };',
      '  }',
      '  return null;',
      '}',
    ].join('\n'),
    attributes: {},
    tags: ['starter'],
  };

  const nodes: SceneNode[] = [
    root,
    lightingFolder,
    terrainFolder,
    structuresFolder,
    scriptsFolder,
    sun,
    skyFill,
    mkPart('BaseMeadow', terrainId, 0, -1.5, 0, 140, 3, 140, '#4d7c0f', 'grass'),
    mkPart('CentralPlaza', terrainId, 0, 0.11, 0, 28, 0.22, 28, '#cbd5e1', 'concrete'),
    spawn,
    mkPart('ArchPillarL', structuresId, -4.5, 3.2, -6, 1.4, 6.0, 1.4, '#f8fafc', 'studs'),
    mkPart('ArchPillarR', structuresId, 4.5, 3.2, -6, 1.4, 6.0, 1.4, '#f8fafc', 'studs'),
    mkPart('ArchHeader', structuresId, 0, 6.5, -6, 11.2, 1.3, 1.8, '#f59e0b', 'studs'),
    mkPart('VictoryOrb', structuresId, 0, 8.2, -6, 1.5, 1.5, 1.5, '#fde047', 'neon', 'sphere'),
    mkPart('StepBlockA', structuresId, -7.5, 0.85, 2, 2.6, 1.4, 2.6, '#e11d48', 'studs'),
    mkPart('StepBlockB', structuresId, 7.5, 1.25, -1, 2.8, 2.2, 2.8, '#14b8a6', 'studs'),
    mkPart('PlayCube', structuresId, 3.2, 1.0, 5.5, 1.2, 1.2, 1.2, '#38bdf8', 'wood', 'box', false),
    starterScript,
  ];

  const doc: PlaceDocument = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: makeNodeUuid(seedHex, 999),
    name: placeName,
    description: descriptionAr,
    environment: {
      skyTopColor: '#1d4ed8',
      skyHorizonColor: '#bae6fd',
      skyBottomColor: '#e0f2fe',
      fogColor: '#bae6fd',
      fogNear: 52,
      fogFar: 165,
      exposure: 1.02,
      gravity: 25,
    },
    rootId,
    nodes,
  };

  return DataModel.fromDocument(doc).toDocument();
}
