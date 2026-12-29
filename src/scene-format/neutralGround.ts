import { DataModel } from './datamodel.ts';
import { SCENE_SCHEMA_VERSION, type PlaceDocument } from './schema.ts';

export const NEUTRAL_WORLD_ROOT_ID = 'cb000000-0000-4000-8000-000000000001';
export const NEUTRAL_GROUND_ID = 'cb000000-0000-4000-8000-000000000002';
export const NEUTRAL_SPAWN_ID = 'cb000000-0000-4000-8000-000000000003';
export const NEUTRAL_SUN_ID = 'cb000000-0000-4000-8000-000000000004';
export const NEUTRAL_HEMI_ID = 'cb000000-0000-4000-8000-000000000005';

/**
 * Bare neutral ground plane used to run the physics engine, camera, and
 * 1.75 m avatar without shipping any bundled or demo maps.
 */
export function buildNeutralGroundDocument(): PlaceDocument {
  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    id: 'cb000000-0000-4000-8000-000000000000',
    name: 'CRAY BOX',
    description: '',
    environment: {
      skyTopColor: '#2B5B84',
      skyHorizonColor: '#BFD9EE',
      skyBottomColor: '#E6EFF6',
      fogColor: '#C9DFEF',
      fogNear: 70,
      fogFar: 220,
      exposure: 1.0,
      gravity: 26,
    },
    rootId: NEUTRAL_WORLD_ROOT_ID,
    nodes: [
      {
        id: NEUTRAL_WORLD_ROOT_ID,
        className: 'Instance',
        name: 'Workspace',
        parentId: null,
        attributes: {},
        tags: [],
      },
      {
        id: NEUTRAL_GROUND_ID,
        className: 'Part',
        name: 'Ground',
        parentId: NEUTRAL_WORLD_ROOT_ID,
        shape: 'box',
        position: { x: 0, y: -0.5, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        size: { x: 160, y: 1, z: 160 },
        color: '#D8DEE8',
        material: 'smooth_plastic',
        roughness: 0.85,
        metalness: 0.0,
        transparency: 0,
        anchored: true,
        canCollide: true,
        castShadow: false,
        receiveShadow: true,
        attributes: {},
        tags: [],
      },
      {
        id: NEUTRAL_SPAWN_ID,
        className: 'SpawnLocation',
        name: 'SpawnLocation',
        parentId: NEUTRAL_WORLD_ROOT_ID,
        position: { x: 0, y: 0.05, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        size: { x: 4, y: 0.1, z: 4 },
        color: '#E6EBF2',
        transparency: 0,
        canCollide: true,
        enabled: true,
        neutral: true,
        facingYaw: 0,
        attributes: {},
        tags: [],
      },
      {
        id: NEUTRAL_SUN_ID,
        className: 'Light',
        name: 'SunLight',
        parentId: NEUTRAL_WORLD_ROOT_ID,
        lightType: 'directional',
        position: { x: 30, y: 45, z: 24 },
        rotation: { x: 0, y: 0, z: 0 },
        color: '#FFF8EA',
        intensity: 2.2,
        range: 140,
        angle: 0.6,
        penumbra: 0.35,
        castShadow: true,
        enabled: true,
        attributes: {},
        tags: [],
      },
      {
        id: NEUTRAL_HEMI_ID,
        className: 'Light',
        name: 'AmbientSky',
        parentId: NEUTRAL_WORLD_ROOT_ID,
        lightType: 'hemisphere',
        position: { x: 0, y: 20, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        color: '#CFE6FA',
        groundColor: '#7C8594',
        intensity: 0.85,
        range: 0,
        angle: 0.6,
        penumbra: 0.35,
        castShadow: false,
        enabled: true,
        attributes: {},
        tags: [],
      },
    ],
  };
}

export function createNeutralGroundModel(): DataModel {
  return DataModel.fromDocument(buildNeutralGroundDocument());
}

export function getNeutralGroundJson(): string {
  return JSON.stringify(buildNeutralGroundDocument());
}
