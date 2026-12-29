import type { PlaceDocument } from '../scene-format/schema.ts';
import type { Vec3 } from '../shared/math.ts';

export const SANDBOX_MEMORY_LIMIT_BYTES = 32 * 1024 * 1024;
export const SANDBOX_MAX_STACK_BYTES = 512 * 1024;
export const SANDBOX_TICK_LIMIT_MS = 100;
export const SANDBOX_STUDIO_TOTAL_LIMIT_MS = 10_000;
export const SANDBOX_MAX_LOGS_PER_RUN = 40;
export const SANDBOX_MAX_TWEENS_PER_RUN = 32;
export const SANDBOX_MAX_EVENTS_PER_RUN = 64;
export const SANDBOX_MAX_EVENT_BYTES = 1000;

export interface SandboxPartSnapshot {
  id: string;
  name: string;
  position: Vec3;
  size: Vec3;
  color: string;
  material: string;
  anchored: boolean;
  canCollide: boolean;
}

export interface SandboxWorkspaceSnapshot {
  placeName: string;
  gravity: number;
  parts: SandboxPartSnapshot[];
}

export interface SandboxPlayerSnapshot {
  id: string;
  displayName: string;
  username: string;
  isGuest: boolean;
  x: number;
  y: number;
  z: number;
}

export interface SandboxTweenIntent {
  partName: string;
  position?: Vec3;
  color?: string;
  transparency?: number;
  durationMs: number;
}

export interface SandboxRemoteIntent {
  name: string;
  payload: Record<string, unknown>;
}

export interface SandboxLogEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
  timestampMs: number;
}

export interface SandboxRunStats {
  cpuMs: number;
  totalStudioCpuMs: number;
  memoryAllocatedBytes: number;
  interrupted: boolean;
  outOfMemory: boolean;
  errorMessage: string | null;
}

export interface SandboxExecResult {
  ok: boolean;
  logs: SandboxLogEntry[];
  tweens: SandboxTweenIntent[];
  remoteEvents: SandboxRemoteIntent[];
  stats: SandboxRunStats;
}

export type SandboxHostMode = 'studio' | 'server' | 'client';

export interface SandboxInitConfig {
  mode: SandboxHostMode;
  memoryLimitBytes?: number;
  tickLimitMs?: number;
  studioTotalLimitMs?: number;
  workspace: SandboxWorkspaceSnapshot;
  players: SandboxPlayerSnapshot[];
  replicatedStorage?: Record<string, unknown>;
}

export function buildWorkspaceSnapshotFromPlace(doc: PlaceDocument): SandboxWorkspaceSnapshot {
  const parts: SandboxPartSnapshot[] = [];
  for (const node of doc.nodes) {
    if (node.className === 'Part') {
      parts.push({
        id: node.id,
        name: node.name,
        position: { ...node.position },
        size: { ...node.size },
        color: node.color,
        material: node.material,
        anchored: node.anchored,
        canCollide: node.canCollide,
      });
    }
  }
  return {
    placeName: doc.name,
    gravity: doc.environment.gravity,
    parts,
  };
}
