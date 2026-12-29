import type {
  WorkerInboundMessage,
  WorkerInboundPayload,
  WorkerOutboundMessage,
} from './clientScriptWorker';
import type {
  SandboxExecResult,
  SandboxInitConfig,
  SandboxPlayerSnapshot,
  SandboxWorkspaceSnapshot,
} from './types';

interface PendingRpc {
  resolve: (res: SandboxExecResult | undefined) => void;
  reject: (err: Error) => void;
  timer: number;
}

export class ClientScriptHost {
  private worker: Worker | null = null;
  private reqSeq = 1;
  private readonly pending = new Map<number, PendingRpc>();
  private disposed = false;

  public async init(config: SandboxInitConfig): Promise<void> {
    this.disposeWorkerOnly();
    this.disposed = false;

    this.worker = new Worker(new URL('./clientScriptWorker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.addEventListener('message', (ev: MessageEvent<WorkerOutboundMessage>) => {
      const msg = ev.data;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      window.clearTimeout(entry.timer);
      this.pending.delete(msg.id);
      if (msg.ok) {
        entry.resolve(msg.result);
      } else {
        entry.reject(new Error(msg.error));
      }
    });

    this.worker.addEventListener('error', (ev: ErrorEvent) => {
      this.rejectAllPending(new Error(ev.message || 'QuickJS Web Worker error'));
    });

    await this.callWorker({ type: 'init', config }, 15_000);
  }

  public async evalScript(source: string, filename = 'client-script.ts'): Promise<SandboxExecResult> {
    const res = await this.callWorker({ type: 'eval', source, filename }, 2500);
    if (!res) throw new Error('Missing execution result from QuickJS Worker');
    return res;
  }

  public async updateWorldState(patch: {
    workspace?: SandboxWorkspaceSnapshot;
    players?: SandboxPlayerSnapshot[];
    replicatedStorage?: Record<string, unknown>;
  }): Promise<void> {
    await this.callWorker({ type: 'updateState', ...patch }, 1500);
  }

  public async dispatchPlayerJoined(player: SandboxPlayerSnapshot): Promise<SandboxExecResult> {
    const res = await this.callWorker({ type: 'playerJoined', player }, 1500);
    if (!res) throw new Error('Missing playerJoined result from QuickJS Worker');
    return res;
  }

  public async dispatchTick(dt: number): Promise<SandboxExecResult> {
    const res = await this.callWorker({ type: 'tick', dt }, 1500);
    if (!res) throw new Error('Missing tick result from QuickJS Worker');
    return res;
  }

  public async dispatchPartTouched(
    partName: string,
    player: SandboxPlayerSnapshot,
  ): Promise<SandboxExecResult> {
    const res = await this.callWorker({ type: 'partTouched', partName, player }, 1500);
    if (!res) throw new Error('Missing partTouched result from QuickJS Worker');
    return res;
  }

  public dispose(): void {
    this.disposed = true;
    this.disposeWorkerOnly();
  }

  private disposeWorkerOnly(): void {
    this.rejectAllPending(new Error('Sandbox worker terminated'));
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private rejectAllPending(err: Error): void {
    for (const entry of this.pending.values()) {
      window.clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  private callWorker(
    payload: WorkerInboundPayload,
    timeoutMs: number,
  ): Promise<SandboxExecResult | undefined> {
    if (this.disposed || !this.worker) {
      return Promise.reject(new Error('QuickJS Web Worker is not active'));
    }
    const id = this.reqSeq++;
    const fullMsg = { ...payload, id } as WorkerInboundMessage;

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        // Hard worker termination fallback if guest script blocks outside QuickJS interrupt
        this.disposeWorkerOnly();
        reject(new Error('تم إنهاء عامل السكربت قسراً لتجاوز المهلة الأمنية.'));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.worker?.postMessage(fullMsg);
    });
  }
}
