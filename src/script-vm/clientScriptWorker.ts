import {
  RELEASE_SYNC,
  newQuickJSWASMModuleFromVariant,
  newVariant,
} from 'quickjs-emscripten';
import type { QuickJSWASMModule } from 'quickjs-emscripten-core';
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { QuickJSSandbox } from './sandboxVm.ts';
import type {
  SandboxExecResult,
  SandboxInitConfig,
  SandboxPlayerSnapshot,
  SandboxWorkspaceSnapshot,
} from './types.ts';

export type WorkerInboundPayload =
  | { type: 'init'; config: SandboxInitConfig }
  | { type: 'eval'; source: string; filename?: string }
  | {
      type: 'updateState';
      workspace?: SandboxWorkspaceSnapshot;
      players?: SandboxPlayerSnapshot[];
      replicatedStorage?: Record<string, unknown>;
    }
  | { type: 'playerJoined'; player: SandboxPlayerSnapshot }
  | { type: 'tick'; dt: number }
  | { type: 'partTouched'; partName: string; player: SandboxPlayerSnapshot }
  | { type: 'dispose' };

export type WorkerInboundMessage = WorkerInboundPayload & { id: number };

export type WorkerOutboundMessage =
  | { id: number; ok: true; result?: SandboxExecResult }
  | { id: number; ok: false; error: string };

interface WorkerScopeLike {
  addEventListener: (type: 'message', listener: (ev: MessageEvent<WorkerInboundMessage>) => void) => void;
  postMessage: (msg: WorkerOutboundMessage) => void;
}

const workerScope = self as unknown as WorkerScopeLike;

let qjsModule: QuickJSWASMModule | null = null;
let sandbox: QuickJSSandbox | null = null;

async function ensureModule(): Promise<QuickJSWASMModule> {
  if (!qjsModule) {
    const variant = newVariant(RELEASE_SYNC, { wasmLocation: wasmUrl });
    qjsModule = await newQuickJSWASMModuleFromVariant(variant);
  }
  return qjsModule;
}

workerScope.addEventListener('message', (ev: MessageEvent<WorkerInboundMessage>) => {
  const msg = ev.data;
  const reqId = msg.id;
  void (async () => {
    try {
      if (msg.type === 'init') {
        if (sandbox) {
          sandbox.dispose();
          sandbox = null;
        }
        const mod = await ensureModule();
        sandbox = new QuickJSSandbox(mod, msg.config);
        workerScope.postMessage({ id: reqId, ok: true });
        return;
      }

      if (msg.type === 'dispose') {
        sandbox?.dispose();
        sandbox = null;
        workerScope.postMessage({ id: reqId, ok: true });
        return;
      }

      if (!sandbox) {
        workerScope.postMessage({
          id: reqId,
          ok: false,
          error: 'Sandbox worker is not initialized.',
        });
        return;
      }

      if (msg.type === 'updateState') {
        sandbox.updateWorldState({
          workspace: msg.workspace,
          players: msg.players,
          replicatedStorage: msg.replicatedStorage,
        });
        workerScope.postMessage({ id: reqId, ok: true });
        return;
      }

      let result: SandboxExecResult;
      if (msg.type === 'eval') {
        result = sandbox.evaluateScript(msg.source, msg.filename);
      } else if (msg.type === 'playerJoined') {
        result = sandbox.dispatchPlayerJoined(msg.player);
      } else if (msg.type === 'tick') {
        result = sandbox.dispatchTick(msg.dt);
      } else if (msg.type === 'partTouched') {
        result = sandbox.dispatchPartTouched(msg.partName, msg.player);
      } else {
        workerScope.postMessage({ id: reqId, ok: false, error: 'Unknown worker command' });
        return;
      }

      workerScope.postMessage({ id: reqId, ok: true, result });
    } catch (err) {
      workerScope.postMessage({
        id: reqId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  })();
});
