import { z } from 'zod';
import { ColorHexSchema, UuidSchema, Vec3Schema } from '../shared/math';

export const SCENE_SCHEMA_VERSION = 1 as const;

export const NodeClassNameSchema = z.enum([
  'Instance',
  'Part',
  'Model',
  'Folder',
  'Light',
  'SpawnLocation',
  'Attachment',
  'Script',
]);

export type NodeClassName = z.infer<typeof NodeClassNameSchema>;

export const PartShapeSchema = z.enum(['box', 'sphere', 'cylinder', 'wedge']);
export type PartShape = z.infer<typeof PartShapeSchema>;

export const PartMaterialSchema = z.enum([
  'studs',
  'plastic',
  'smooth_plastic',
  'wood',
  'concrete',
  'metal',
  'glass',
  'grass',
  'water',
  'neon',
]);
export type PartMaterial = z.infer<typeof PartMaterialSchema>;

export const LightTypeSchema = z.enum(['directional', 'hemisphere', 'point', 'spot']);
export type LightType = z.infer<typeof LightTypeSchema>;

export const AttachmentPointSchema = z.enum([
  'Hat',
  'Hair',
  'Face',
  'Neck',
  'Back',
  'Waist',
  'Grip',
  'Custom',
]);
export type AttachmentPoint = z.infer<typeof AttachmentPointSchema>;

export const ScriptTypeSchema = z.enum(['server', 'client', 'module']);
export type ScriptType = z.infer<typeof ScriptTypeSchema>;

export const AttributeValueSchema = z.union([z.string().max(256), z.number().finite(), z.boolean()]);
export type AttributeValue = z.infer<typeof AttributeValueSchema>;

const BaseNodeFields = {
  id: UuidSchema,
  name: z.string().min(1).max(120),
  parentId: UuidSchema.nullable(),
  attributes: z.record(z.string().min(1).max(64), AttributeValueSchema).default({}),
  tags: z.array(z.string().min(1).max(40)).max(32).default([]),
};

export const InstanceNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Instance'),
});

export const FolderNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Folder'),
});

export const ModelNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Model'),
  primaryPartId: UuidSchema.nullable().default(null),
});

export const PartNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Part'),
  shape: PartShapeSchema.default('box'),
  position: Vec3Schema,
  rotation: Vec3Schema.default({ x: 0, y: 0, z: 0 }),
  size: z.object({
    x: z.number().finite().positive().max(2048),
    y: z.number().finite().positive().max(2048),
    z: z.number().finite().positive().max(2048),
  }),
  color: ColorHexSchema.default('#d8dce3'),
  material: PartMaterialSchema.default('studs'),
  roughness: z.number().finite().min(0).max(1).default(0.65),
  metalness: z.number().finite().min(0).max(1).default(0.05),
  transparency: z.number().finite().min(0).max(1).default(0),
  anchored: z.boolean().default(true),
  canCollide: z.boolean().default(true),
  castShadow: z.boolean().default(true),
  receiveShadow: z.boolean().default(true),
});

export const SpawnLocationNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('SpawnLocation'),
  position: Vec3Schema,
  rotation: Vec3Schema.default({ x: 0, y: 0, z: 0 }),
  size: z.object({
    x: z.number().finite().positive().max(64),
    y: z.number().finite().positive().max(16),
    z: z.number().finite().positive().max(64),
  }),
  color: ColorHexSchema.default('#f59e0b'),
  transparency: z.number().finite().min(0).max(1).default(0),
  canCollide: z.boolean().default(true),
  enabled: z.boolean().default(true),
  neutral: z.boolean().default(true),
  facingYaw: z.number().finite().default(0),
});

export const LightNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Light'),
  lightType: LightTypeSchema,
  color: ColorHexSchema.default('#fff5e0'),
  groundColor: ColorHexSchema.default('#64748b').optional(),
  intensity: z.number().finite().min(0).max(20).default(1.2),
  range: z.number().finite().min(0).max(500).default(24),
  angle: z.number().finite().min(0.05).max(Math.PI / 2).default(0.6),
  penumbra: z.number().finite().min(0).max(1).default(0.35),
  position: Vec3Schema,
  rotation: Vec3Schema.default({ x: 0, y: 0, z: 0 }),
  castShadow: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

export const AttachmentNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Attachment'),
  attachmentPoint: AttachmentPointSchema.default('Custom'),
  position: Vec3Schema,
  rotation: Vec3Schema.default({ x: 0, y: 0, z: 0 }),
});

export const ScriptNodeSchema = z.object({
  ...BaseNodeFields,
  className: z.literal('Script'),
  scriptType: ScriptTypeSchema.default('server'),
  source: z.string().max(65536).default(''),
  enabled: z.boolean().default(true),
});

export const SceneNodeSchema = z.discriminatedUnion('className', [
  InstanceNodeSchema,
  FolderNodeSchema,
  ModelNodeSchema,
  PartNodeSchema,
  SpawnLocationNodeSchema,
  LightNodeSchema,
  AttachmentNodeSchema,
  ScriptNodeSchema,
]);

export type InstanceNode = z.infer<typeof InstanceNodeSchema>;
export type FolderNode = z.infer<typeof FolderNodeSchema>;
export type ModelNode = z.infer<typeof ModelNodeSchema>;
export type PartNode = z.infer<typeof PartNodeSchema>;
export type SpawnLocationNode = z.infer<typeof SpawnLocationNodeSchema>;
export type LightNode = z.infer<typeof LightNodeSchema>;
export type AttachmentNode = z.infer<typeof AttachmentNodeSchema>;
export type ScriptNode = z.infer<typeof ScriptNodeSchema>;
export type SceneNode = z.infer<typeof SceneNodeSchema>;

export const EnvironmentSettingsSchema = z.object({
  skyTopColor: ColorHexSchema.default('#3b82d6'),
  skyHorizonColor: ColorHexSchema.default('#c8e4fb'),
  skyBottomColor: ColorHexSchema.default('#e2edf7'),
  fogColor: ColorHexSchema.default('#c8e4fb'),
  fogNear: z.number().finite().min(10).max(500).default(55),
  fogFar: z.number().finite().min(30).max(1200).default(165),
  exposure: z.number().finite().min(0.4).max(2.0).default(1.08),
  gravity: z.number().finite().min(2).max(50).default(24),
});

export type EnvironmentSettings = z.infer<typeof EnvironmentSettingsSchema>;

export const PlaceDocumentSchema = z.object({
  schemaVersion: z.literal(SCENE_SCHEMA_VERSION),
  id: UuidSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).default(''),
  environment: EnvironmentSettingsSchema,
  rootId: UuidSchema,
  nodes: z.array(SceneNodeSchema).min(1).max(10000),
});

export type PlaceDocument = z.infer<typeof PlaceDocumentSchema>;
