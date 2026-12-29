import { getQuickJS, newQuickJSWASMModule } from 'quickjs-emscripten';
import type { QuickJSWASMModule } from 'quickjs-emscripten-core';
import type { PlaceDocument, ScriptNode } from '../src/scene-format/schema.ts';
import { QuickJSSandbox } from '../src/script-vm/sandboxVm.ts';
import {
  SANDBOX_MEMORY_LIMIT_BYTES,
  SANDBOX_STUDIO_TOTAL_LIMIT_MS,
  SANDBOX_TICK_LIMIT_MS,
  buildWorkspaceSnapshotFromPlace,
  type SandboxExecResult,
  type SandboxHostMode,
  type SandboxPlayerSnapshot,
} from '../src/script-vm/types.ts';

let sharedServerModulePromise: Promise<QuickJSWASMModule> | null = null;

export async function getServerQuickJSModule(isolatedWasm = false): Promise<QuickJSWASMModule> {
  if (isolatedWasm) {
    return newQuickJSWASMModule();
  }
  if (!sharedServerModulePromise) {
    sharedServerModulePromise = getQuickJS();
  }
  return sharedServerModulePromise;
}

export async function runIsolatedServerScript(opts: {
  doc: PlaceDocument;
  source: string;
  scriptName?: string;
  player: SandboxPlayerSnapshot;
  mode?: SandboxHostMode;
  isolatedWasm?: boolean;
}): Promise<SandboxExecResult> {
  const qjs = await getServerQuickJSModule(opts.isolatedWasm ?? false);
  const sandbox = new QuickJSSandbox(qjs, {
    mode: opts.mode ?? 'server',
    memoryLimitBytes: SANDBOX_MEMORY_LIMIT_BYTES,
    tickLimitMs: SANDBOX_TICK_LIMIT_MS,
    studioTotalLimitMs: SANDBOX_STUDIO_TOTAL_LIMIT_MS,
    workspace: buildWorkspaceSnapshotFromPlace(opts.doc),
    players: [opts.player],
    replicatedStorage: {
      placeId: opts.doc.id,
      placeName: opts.doc.name,
      schemaVersion: opts.doc.schemaVersion,
    },
  });

  try {
    const evalRes = sandbox.evaluateScript(opts.source, opts.scriptName ?? 'server-script.ts');
    if (!evalRes.ok) return evalRes;

    const joinRes = sandbox.dispatchPlayerJoined(opts.player);
    return {
      ok: joinRes.ok,
      logs: [...evalRes.logs, ...joinRes.logs],
      tweens: [...evalRes.tweens, ...joinRes.tweens],
      remoteEvents: [...evalRes.remoteEvents, ...joinRes.remoteEvents],
      stats: {
        ...joinRes.stats,
        cpuMs: evalRes.stats.cpuMs + joinRes.stats.cpuMs,
      },
    };
  } finally {
    sandbox.dispose();
  }
}

export class ServerScriptManager {
  private sandbox: QuickJSSandbox | null = null;
  private disposed = false;

  constructor(
    private readonly doc: PlaceDocument,
    private readonly serverScripts: ScriptNode[],
  ) {}

  public async init(initialPlayers: SandboxPlayerSnapshot[] = []): Promise<void> {
    if (this.disposed || this.serverScripts.length === 0) return;
    // Create an isolated WASM runtime & context for this room
    const qjs = await getServerQuickJSModule(true);
    if (this.disposed) return;

    this.sandbox = new QuickJSSandbox(qjs, {
      mode: 'server',
      memoryLimitBytes: SANDBOX_MEMORY_LIMIT_BYTES,
      tickLimitMs: SANDBOX_TICK_LIMIT_MS,
      workspace: buildWorkspaceSnapshotFromPlace(this.doc),
      players: initialPlayers,
      replicatedStorage: {
        placeId: this.doc.id,
        placeName: this.doc.name,
      },
    });

    for (const s of this.serverScripts) {
      if (!s.enabled) continue;
      this.sandbox.evaluateScript(s.source, `${s.name}.ts`);
    }
  }

  public syncPlayers(players: SandboxPlayerSnapshot[]): void {
    this.sandbox?.updateWorldState({ players });
  }

  public onPlayerJoined(player: SandboxPlayerSnapshot, allPlayers: SandboxPlayerSnapshot[]): SandboxExecResult | null {
    if (!this.sandbox || this.disposed) return null;
    this.sandbox.updateWorldState({ players: allPlayers });
    return this.sandbox.dispatchPlayerJoined(player);
  }

  public dispose(): void {
    this.disposed = true;
    this.sandbox?.dispose();
    this.sandbox = null;
  }
}
