import type {
  QuickJSContext,
  QuickJSHandle,
  QuickJSRuntime,
  QuickJSWASMModule,
} from 'quickjs-emscripten-core';
import {
  SANDBOX_MAX_EVENT_BYTES,
  SANDBOX_MAX_EVENTS_PER_RUN,
  SANDBOX_MAX_LOGS_PER_RUN,
  SANDBOX_MAX_STACK_BYTES,
  SANDBOX_MAX_TWEENS_PER_RUN,
  SANDBOX_MEMORY_LIMIT_BYTES,
  SANDBOX_STUDIO_TOTAL_LIMIT_MS,
  SANDBOX_TICK_LIMIT_MS,
  type SandboxExecResult,
  type SandboxInitConfig,
  type SandboxLogEntry,
  type SandboxPlayerSnapshot,
  type SandboxRemoteIntent,
  type SandboxTweenIntent,
  type SandboxWorkspaceSnapshot,
} from './types.ts';

function normalizeScriptSource(source: string): string {
  // Support clean ES export declarations in user scripts while preserving line count
  // and keeping module loader disabled inside QuickJS.
  return source.replace(/(^|[;\n])\s*export\s+(?=(?:async\s+)?(?:function|const|let|var)\b)/gm, '$1');
}

function deepFreezeJsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

const SEALED_BOOTSTRAP_JS = `
(function() {
  const blockEval = function() {
    throw new Error("SecurityError: eval is disabled in Cray Box sandbox");
  };
  const blockFn = function() {
    throw new Error("SecurityError: Function constructor is disabled in Cray Box sandbox");
  };

  const lockCtor = function(proto) {
    if (!proto) return;
    try {
      Object.defineProperty(proto, "constructor", {
        value: blockFn,
        writable: false,
        configurable: false,
        enumerable: false
      });
    } catch (_) {}
  };

  lockCtor(Object.getPrototypeOf(function() {}));
  lockCtor(Object.getPrototypeOf(async function() {}));
  lockCtor(Object.getPrototypeOf(function*() {}));
  lockCtor(Object.getPrototypeOf(async function*() {}));

  Object.defineProperty(globalThis, "eval", {
    value: blockEval,
    writable: false,
    configurable: false,
    enumerable: false
  });
  Object.defineProperty(globalThis, "Function", {
    value: blockFn,
    writable: false,
    configurable: false,
    enumerable: false
  });

  const forbiddenNames = [
    "window", "document", "fetch", "fs", "process", "require",
    "module", "exports", "global", "XMLHttpRequest", "WebSocket",
    "localStorage", "sessionStorage", "importScripts", "Buffer", "Deno", "Bun",
    "WebAssembly"
  ];
  for (let i = 0; i < forbiddenNames.length; i++) {
    Object.defineProperty(globalThis, forbiddenNames[i], {
      value: undefined,
      writable: false,
      configurable: false,
      enumerable: false
    });
  }

  // Capture sealed host bridge functions then strip them from globalThis
  const hostLog = globalThis.__cb_log;
  const hostGetWorkspace = globalThis.__cb_get_workspace;
  const hostGetPlayers = globalThis.__cb_get_players;
  const hostGetStorage = globalThis.__cb_get_storage;
  const hostTween = globalThis.__cb_tween;
  const hostFireRemote = globalThis.__cb_fire_remote;

  delete globalThis.__cb_log;
  delete globalThis.__cb_get_workspace;
  delete globalThis.__cb_get_players;
  delete globalThis.__cb_get_storage;
  delete globalThis.__cb_tween;
  delete globalThis.__cb_fire_remote;

  // Guard single giant allocations (ArrayBuffer / TypedArrays / Array / String.repeat)
  const MAX_SINGLE_BYTES = 16 * 1024 * 1024;
  const MAX_ARRAY_LEN = 250000;
  const OrigArrayBuffer = globalThis.ArrayBuffer;
  if (typeof OrigArrayBuffer === "function") {
    const SafeArrayBuffer = function(byteLength) {
      const len = Number(byteLength || 0);
      if (len > MAX_SINGLE_BYTES) {
        throw new RangeError("Out of memory: ArrayBuffer exceeds 16 MB allocation guard");
      }
      return new OrigArrayBuffer(len);
    };
    SafeArrayBuffer.prototype = OrigArrayBuffer.prototype;
    SafeArrayBuffer.isView = OrigArrayBuffer.isView;
    Object.defineProperty(globalThis, "ArrayBuffer", {
      value: SafeArrayBuffer,
      writable: false,
      configurable: false
    });
  }

  const typedNames = [
    "Uint8Array", "Int8Array", "Uint8ClampedArray",
    "Int16Array", "Uint16Array", "Int32Array", "Uint32Array",
    "Float32Array", "Float64Array"
  ];
  for (let i = 0; i < typedNames.length; i++) {
    const tName = typedNames[i];
    const OrigTyped = globalThis[tName];
    if (typeof OrigTyped === "function") {
      const bpe = OrigTyped.BYTES_PER_ELEMENT || 1;
      const SafeTyped = function(arg, byteOffset, length) {
        if (typeof arg === "number" && arg * bpe > MAX_SINGLE_BYTES) {
          throw new RangeError("Out of memory: TypedArray exceeds 16 MB allocation guard");
        }
        if (arguments.length >= 3) return new OrigTyped(arg, byteOffset, length);
        if (arguments.length === 2) return new OrigTyped(arg, byteOffset);
        return new OrigTyped(arg);
      };
      SafeTyped.BYTES_PER_ELEMENT = bpe;
      SafeTyped.prototype = OrigTyped.prototype;
      Object.defineProperty(globalThis, tName, {
        value: SafeTyped,
        writable: false,
        configurable: false
      });
    }
  }

  const origRepeat = String.prototype.repeat;
  Object.defineProperty(String.prototype, "repeat", {
    value: function(count) {
      const n = Number(count || 0);
      if (this.length * n > MAX_SINGLE_BYTES) {
        throw new RangeError("Out of memory: String.repeat exceeds allocation guard");
      }
      return origRepeat.call(this, n);
    },
    writable: false,
    configurable: false
  });

  const OrigArray = globalThis.Array;
  const SafeArray = function(...args) {
    if (args.length === 1 && typeof args[0] === "number" && args[0] > MAX_ARRAY_LEN) {
      throw new RangeError("Out of memory: Array length exceeds sandbox allocation guard");
    }
    return new OrigArray(...args);
  };
  SafeArray.isArray = OrigArray.isArray;
  SafeArray.from = OrigArray.from;
  SafeArray.of = OrigArray.of;
  SafeArray.prototype = OrigArray.prototype;
  Object.defineProperty(globalThis, "Array", {
    value: SafeArray,
    writable: false,
    configurable: false
  });

  const deepFreeze = function(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    Object.freeze(obj);
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      deepFreeze(obj[keys[i]]);
    }
    return obj;
  };

  class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
      const nx = Number(x);
      const ny = Number(y);
      const nz = Number(z);
      this.x = Number.isFinite(nx) ? nx : 0;
      this.y = Number.isFinite(ny) ? ny : 0;
      this.z = Number.isFinite(nz) ? nz : 0;
      Object.freeze(this);
    }
    add(other) {
      return new Vector3(this.x + (other?.x ?? 0), this.y + (other?.y ?? 0), this.z + (other?.z ?? 0));
    }
    sub(other) {
      return new Vector3(this.x - (other?.x ?? 0), this.y - (other?.y ?? 0), this.z - (other?.z ?? 0));
    }
    mul(scalar) {
      const s = Number(scalar);
      const f = Number.isFinite(s) ? s : 1;
      return new Vector3(this.x * f, this.y * f, this.z * f);
    }
    magnitude() {
      return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
    }
    dot(other) {
      return this.x * (other?.x ?? 0) + this.y * (other?.y ?? 0) + this.z * (other?.z ?? 0);
    }
    distanceTo(other) {
      return this.sub(other).magnitude();
    }
  }
  Vector3.zero = new Vector3(0, 0, 0);
  Vector3.one = new Vector3(1, 1, 1);
  Vector3.up = new Vector3(0, 1, 0);
  Object.freeze(Vector3.prototype);
  Object.freeze(Vector3);

  const touchHandlers = [];
  const playerJoinedHandlers = [];
  const remoteHandlers = {};

  const Workspace = Object.freeze({
    getName() {
      const snap = JSON.parse(hostGetWorkspace());
      return String(snap.placeName || "");
    },
    getGravity() {
      const snap = JSON.parse(hostGetWorkspace());
      return Number(snap.gravity || 24);
    },
    getPartCount() {
      const snap = JSON.parse(hostGetWorkspace());
      return Array.isArray(snap.parts) ? snap.parts.length : 0;
    },
    getParts() {
      const snap = JSON.parse(hostGetWorkspace());
      return deepFreeze(Array.isArray(snap.parts) ? snap.parts : []);
    },
    findPart(name) {
      const snap = JSON.parse(hostGetWorkspace());
      const parts = Array.isArray(snap.parts) ? snap.parts : [];
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].name === name) return deepFreeze(parts[i]);
      }
      return null;
    },
    onPartTouched(cb) {
      if (typeof cb === "function") touchHandlers.push(cb);
    }
  });

  const Players = Object.freeze({
    getCount() {
      const arr = JSON.parse(hostGetPlayers());
      return Array.isArray(arr) ? arr.length : 0;
    },
    getPlayers() {
      const arr = JSON.parse(hostGetPlayers());
      return deepFreeze(Array.isArray(arr) ? arr : []);
    },
    getPlayer(id) {
      const arr = JSON.parse(hostGetPlayers());
      if (!Array.isArray(arr)) return null;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i].id === id) return deepFreeze(arr[i]);
      }
      return null;
    },
    onPlayerJoined(cb) {
      if (typeof cb === "function") playerJoinedHandlers.push(cb);
    }
  });

  const ReplicatedStorage = Object.freeze({
    get(key) {
      const data = JSON.parse(hostGetStorage());
      const val = data && Object.prototype.hasOwnProperty.call(data, String(key)) ? data[String(key)] : undefined;
      return deepFreeze(val);
    },
    keys() {
      const data = JSON.parse(hostGetStorage());
      return Object.freeze(data ? Object.keys(data) : []);
    },
    getAll() {
      const data = JSON.parse(hostGetStorage());
      return deepFreeze(data || {});
    }
  });

  const RemoteEvent = Object.freeze({
    fire(name, payload) {
      return hostFireRemote(String(name || ""), JSON.stringify(payload ?? {}));
    },
    on(name, cb) {
      const key = String(name || "");
      if (typeof cb === "function") {
        if (!remoteHandlers[key]) remoteHandlers[key] = [];
        remoteHandlers[key].push(cb);
      }
    }
  });

  const Tween = Object.freeze({
    create(partName, spec) {
      return hostTween(String(partName || ""), JSON.stringify(spec ?? {}));
    }
  });

  const safeConsole = Object.freeze({
    log: function(...args) { hostLog("log", args.map(String).join(" ")); },
    info: function(...args) { hostLog("log", args.map(String).join(" ")); },
    warn: function(...args) { hostLog("warn", args.map(String).join(" ")); },
    error: function(...args) { hostLog("error", args.map(String).join(" ")); }
  });

  Object.defineProperty(globalThis, "Vector3", { value: Vector3, writable: false, configurable: false });
  Object.defineProperty(globalThis, "Workspace", { value: Workspace, writable: false, configurable: false });
  Object.defineProperty(globalThis, "Players", { value: Players, writable: false, configurable: false });
  Object.defineProperty(globalThis, "ReplicatedStorage", { value: ReplicatedStorage, writable: false, configurable: false });
  Object.defineProperty(globalThis, "RemoteEvent", { value: RemoteEvent, writable: false, configurable: false });
  Object.defineProperty(globalThis, "Tween", { value: Tween, writable: false, configurable: false });
  Object.defineProperty(globalThis, "console", { value: safeConsole, writable: false, configurable: false });

  // Internal dispatch entrypoint used only by the host via ctx.evalCode
  Object.defineProperty(globalThis, "__cb_dispatch", {
    value: Object.freeze({
      playerJoined(playerJson) {
        const p = deepFreeze(JSON.parse(playerJson));
        if (typeof globalThis.onPlayerJoined === "function") {
          globalThis.onPlayerJoined(p);
        }
        for (let i = 0; i < playerJoinedHandlers.length; i++) {
          playerJoinedHandlers[i](p);
        }
      },
      partTouched(partName, playerJson) {
        const p = deepFreeze(JSON.parse(playerJson));
        if (typeof globalThis.onPartTouched === "function") {
          globalThis.onPartTouched(partName, p);
        }
        for (let i = 0; i < touchHandlers.length; i++) {
          touchHandlers[i](partName, p);
        }
      },
      tick(dt) {
        if (typeof globalThis.onTick === "function") {
          globalThis.onTick(dt);
        }
      },
      remote(name, payloadJson) {
        const data = deepFreeze(JSON.parse(payloadJson));
        const list = remoteHandlers[name];
        if (Array.isArray(list)) {
          for (let i = 0; i < list.length; i++) list[i](data);
        }
      }
    }),
    writable: false,
    configurable: false,
    enumerable: false
  });
})();
`;

export class QuickJSSandbox {
  private readonly qjs: QuickJSWASMModule;
  private readonly config: SandboxInitConfig;
  private readonly memoryLimitBytes: number;
  private readonly tickLimitMs: number;
  private readonly studioTotalLimitMs: number;

  private runtime: QuickJSRuntime;
  private ctx: QuickJSContext;
  private workspace: SandboxWorkspaceSnapshot;
  private players: SandboxPlayerSnapshot[];
  private replicatedStorage: Record<string, unknown>;

  private totalStudioCpuMs = 0;
  private activeCallStartMs = 0;
  private activeInterruptReason: 'tick' | 'studio_total' | 'memory' | null = null;
  private checkingMemory = false;
  private disposed = false;

  private runLogs: SandboxLogEntry[] = [];
  private runTweens: SandboxTweenIntent[] = [];
  private runEvents: SandboxRemoteIntent[] = [];

  constructor(qjs: QuickJSWASMModule, config: SandboxInitConfig) {
    this.qjs = qjs;
    this.config = config;
    this.memoryLimitBytes = config.memoryLimitBytes ?? SANDBOX_MEMORY_LIMIT_BYTES;
    this.tickLimitMs = config.tickLimitMs ?? SANDBOX_TICK_LIMIT_MS;
    this.studioTotalLimitMs = config.studioTotalLimitMs ?? SANDBOX_STUDIO_TOTAL_LIMIT_MS;

    this.workspace = deepFreezeJsonClone(config.workspace);
    this.players = deepFreezeJsonClone(config.players);
    this.replicatedStorage = deepFreezeJsonClone(config.replicatedStorage ?? {});

    this.runtime = this.qjs.newRuntime();
    this.runtime.setMemoryLimit(this.memoryLimitBytes);
    this.runtime.setMaxStackSize(SANDBOX_MAX_STACK_BYTES);
    this.runtime.setInterruptHandler(() => {
      if (this.activeCallStartMs <= 0) return false;
      const elapsedThisCall = Date.now() - this.activeCallStartMs;
      if (elapsedThisCall > this.tickLimitMs) {
        this.activeInterruptReason = 'tick';
        return true;
      }
      if (
        this.config.mode === 'studio' &&
        this.totalStudioCpuMs + elapsedThisCall > this.studioTotalLimitMs
      ) {
        this.activeInterruptReason = 'studio_total';
        return true;
      }
      if (!this.checkingMemory && !this.disposed) {
        this.checkingMemory = true;
        try {
          const used = this.getAllocatedMemoryBytes();
          if (used > this.memoryLimitBytes) {
            this.activeInterruptReason = 'memory';
            return true;
          }
        } finally {
          this.checkingMemory = false;
        }
      }
      return false;
    });

    this.ctx = this.runtime.newContext();
    this.installSealedEnvironment();
  }

  public updateWorldState(patch: {
    workspace?: SandboxWorkspaceSnapshot;
    players?: SandboxPlayerSnapshot[];
    replicatedStorage?: Record<string, unknown>;
  }): void {
    if (patch.workspace) this.workspace = deepFreezeJsonClone(patch.workspace);
    if (patch.players) this.players = deepFreezeJsonClone(patch.players);
    if (patch.replicatedStorage) {
      this.replicatedStorage = deepFreezeJsonClone(patch.replicatedStorage);
    }
  }

  public getTotalStudioCpuMs(): number {
    return this.totalStudioCpuMs;
  }

  public addSimulatedCpuMs(ms: number): void {
    if (Number.isFinite(ms) && ms > 0) {
      this.totalStudioCpuMs += ms;
    }
  }

  public evaluateScript(source: string, filename = 'user-script.ts'): SandboxExecResult {
    if (this.disposed) {
      return this.buildDisposedError();
    }
    const cleanSource = normalizeScriptSource(source);
    return this.executeSandboxed(() => {
      const result = this.ctx.evalCode(cleanSource, filename, { type: 'global' });
      if (result.error) {
        const dumped = this.dumpAndDispose(result.error);
        throw new Error(this.formatGuestError(dumped));
      }
      result.value.dispose();
    });
  }

  public dispatchPlayerJoined(player: SandboxPlayerSnapshot): SandboxExecResult {
    const safeJson = JSON.stringify(player);
    return this.executeSandboxed(() => {
      const code = `globalThis.__cb_dispatch.playerJoined(${JSON.stringify(safeJson)});`;
      const result = this.ctx.evalCode(code, 'dispatch-player-joined.js', { type: 'global' });
      if (result.error) {
        const dumped = this.dumpAndDispose(result.error);
        throw new Error(this.formatGuestError(dumped));
      }
      result.value.dispose();
    });
  }

  public dispatchTick(dt: number): SandboxExecResult {
    const safeDt = Number.isFinite(dt) ? Math.max(0.001, Math.min(0.25, dt)) : 0.05;
    return this.executeSandboxed(() => {
      const code = `globalThis.__cb_dispatch.tick(${safeDt});`;
      const result = this.ctx.evalCode(code, 'dispatch-tick.js', { type: 'global' });
      if (result.error) {
        const dumped = this.dumpAndDispose(result.error);
        throw new Error(this.formatGuestError(dumped));
      }
      result.value.dispose();
    });
  }

  public dispatchPartTouched(
    partName: string,
    player: SandboxPlayerSnapshot,
  ): SandboxExecResult {
    const safePlayerJson = JSON.stringify(player);
    return this.executeSandboxed(() => {
      const code = `globalThis.__cb_dispatch.partTouched(${JSON.stringify(partName)}, ${JSON.stringify(safePlayerJson)});`;
      const result = this.ctx.evalCode(code, 'dispatch-touch.js', { type: 'global' });
      if (result.error) {
        const dumped = this.dumpAndDispose(result.error);
        throw new Error(this.formatGuestError(dumped));
      }
      result.value.dispose();
    });
  }

  public getAllocatedMemoryBytes(): number {
    if (this.disposed) return 0;
    const usageHandle = this.runtime.computeMemoryUsage();
    const dumped = this.ctx.dump(usageHandle) as { memory_used_size?: number } | null;
    usageHandle.dispose();
    return Number(dumped?.memory_used_size ?? 0);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ctx.dispose();
    this.runtime.dispose();
  }

  private installSealedEnvironment(): void {
    const handles: QuickJSHandle[] = [];
    const track = <T extends QuickJSHandle>(h: T): T => {
      handles.push(h);
      return h;
    };

    try {
      const logFn = track(
        this.ctx.newFunction('__cb_log', (levelHandle, textHandle) => {
          if (this.runLogs.length >= SANDBOX_MAX_LOGS_PER_RUN) return;
          const rawLvl = this.ctx.getString(levelHandle);
          const level = rawLvl === 'warn' || rawLvl === 'error' ? rawLvl : 'log';
          const text = this.ctx.getString(textHandle).slice(0, 400);
          this.runLogs.push({ level, text, timestampMs: Date.now() });
        }),
      );

      const getWsFn = track(
        this.ctx.newFunction('__cb_get_workspace', () => {
          return this.ctx.newString(JSON.stringify(this.workspace));
        }),
      );

      const getPlayersFn = track(
        this.ctx.newFunction('__cb_get_players', () => {
          return this.ctx.newString(JSON.stringify(this.players));
        }),
      );

      const getStorageFn = track(
        this.ctx.newFunction('__cb_get_storage', () => {
          return this.ctx.newString(JSON.stringify(this.replicatedStorage));
        }),
      );

      const tweenFn = track(
        this.ctx.newFunction('__cb_tween', (partNameHandle, specJsonHandle) => {
          if (this.runTweens.length >= SANDBOX_MAX_TWEENS_PER_RUN) {
            return this.ctx.false;
          }
          const partName = this.ctx.getString(partNameHandle).slice(0, 80);
          let parsed: Record<string, unknown> = {};
          try {
            parsed = JSON.parse(this.ctx.getString(specJsonHandle)) as Record<string, unknown>;
          } catch {
            return this.ctx.false;
          }
          const durationRaw = Number(parsed.durationMs ?? 500);
          const durationMs = Math.max(50, Math.min(10_000, Number.isFinite(durationRaw) ? durationRaw : 500));
          const intent: SandboxTweenIntent = { partName, durationMs };
          if (typeof parsed.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.color)) {
            intent.color = parsed.color;
          }
          if (typeof parsed.transparency === 'number' && Number.isFinite(parsed.transparency)) {
            intent.transparency = Math.max(0, Math.min(1, parsed.transparency));
          }
          const pos = parsed.position as { x?: unknown; y?: unknown; z?: unknown } | undefined;
          if (
            pos &&
            typeof pos.x === 'number' &&
            typeof pos.y === 'number' &&
            typeof pos.z === 'number' &&
            Number.isFinite(pos.x) &&
            Number.isFinite(pos.y) &&
            Number.isFinite(pos.z)
          ) {
            intent.position = { x: pos.x, y: pos.y, z: pos.z };
          }
          this.runTweens.push(intent);
          return this.ctx.true;
        }),
      );

      const remoteFn = track(
        this.ctx.newFunction('__cb_fire_remote', (nameHandle, payloadJsonHandle) => {
          if (this.runEvents.length >= SANDBOX_MAX_EVENTS_PER_RUN) {
            return this.ctx.false;
          }
          const name = this.ctx.getString(nameHandle).slice(0, 40);
          const rawJson = this.ctx.getString(payloadJsonHandle);
          if (utf8ByteLength(rawJson) > SANDBOX_MAX_EVENT_BYTES) {
            throw new Error(`RemoteEvent payload exceeds ${SANDBOX_MAX_EVENT_BYTES} bytes`);
          }
          let payload: Record<string, unknown> = {};
          try {
            const p = JSON.parse(rawJson) as unknown;
            if (typeof p === 'object' && p !== null && !Array.isArray(p)) {
              payload = p as Record<string, unknown>;
            }
          } catch {
            return this.ctx.false;
          }
          this.runEvents.push({ name, payload });
          return this.ctx.true;
        }),
      );

      this.ctx.setProp(this.ctx.global, '__cb_log', logFn);
      this.ctx.setProp(this.ctx.global, '__cb_get_workspace', getWsFn);
      this.ctx.setProp(this.ctx.global, '__cb_get_players', getPlayersFn);
      this.ctx.setProp(this.ctx.global, '__cb_get_storage', getStorageFn);
      this.ctx.setProp(this.ctx.global, '__cb_tween', tweenFn);
      this.ctx.setProp(this.ctx.global, '__cb_fire_remote', remoteFn);

      const bootRes = this.ctx.evalCode(SEALED_BOOTSTRAP_JS, 'sandbox-bootstrap.js', {
        type: 'global',
      });
      if (bootRes.error) {
        const err = this.dumpAndDispose(bootRes.error);
        throw new Error(`Failed to install sandbox bootstrap: ${JSON.stringify(err)}`);
      }
      bootRes.value.dispose();
    } finally {
      for (const h of handles) {
        h.dispose();
      }
    }
  }

  private executeSandboxed(fn: () => void): SandboxExecResult {
    this.runLogs = [];
    this.runTweens = [];
    this.runEvents = [];
    this.activeInterruptReason = null;

    if (
      this.config.mode === 'studio' &&
      this.totalStudioCpuMs >= this.studioTotalLimitMs
    ) {
      return {
        ok: false,
        logs: [],
        tweens: [],
        remoteEvents: [],
        stats: {
          cpuMs: 0,
          totalStudioCpuMs: this.totalStudioCpuMs,
          memoryAllocatedBytes: this.getAllocatedMemoryBytes(),
          interrupted: true,
          outOfMemory: false,
          errorMessage: `تم إيقاف السكربت: تجاوز الحد الإجمالي للاستوديو (${this.studioTotalLimitMs / 1000} ثوانٍ).`,
        },
      };
    }

    this.activeCallStartMs = Date.now();
    let errorMessage: string | null = null;
    let outOfMemory = false;
    let elapsed = 0;

    try {
      fn();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      if (/out of memory|oom|allocation/i.test(errorMessage)) {
        outOfMemory = true;
      }
    } finally {
      elapsed = Math.max(0, Date.now() - this.activeCallStartMs);
      this.activeCallStartMs = 0;
      this.totalStudioCpuMs += elapsed;

      if (this.activeInterruptReason === 'tick') {
        errorMessage = `تم إيقاف التنفيذ: تجاوز السكربت المهلة المسموحة للخطوة (${this.tickLimitMs}ms).`;
      } else if (this.activeInterruptReason === 'studio_total') {
        errorMessage = `تم إيقاف التنفيذ: تجاوز السكربت الحد الإجمالي في الاستوديو (${this.studioTotalLimitMs / 1000} ثوانٍ).`;
      } else if (this.activeInterruptReason === 'memory') {
        outOfMemory = true;
        errorMessage = `تم إيقاف التنفيذ: تجاوز السكربت حد الذاكرة المسموح (${Math.round(this.memoryLimitBytes / (1024 * 1024))} MB).`;
      }
    }

    const memBytes = this.getAllocatedMemoryBytes();
    const interrupted = this.activeInterruptReason !== null;

    return {
      ok: errorMessage === null,
      logs: [...this.runLogs],
      tweens: [...this.runTweens],
      remoteEvents: [...this.runEvents],
      stats: {
        cpuMs: elapsed,
        totalStudioCpuMs: this.totalStudioCpuMs,
        memoryAllocatedBytes: memBytes,
        interrupted,
        outOfMemory,
        errorMessage,
      },
    };
  }

  private dumpAndDispose(handle: QuickJSHandle): unknown {
    const val = this.ctx.dump(handle);
    handle.dispose();
    return val;
  }

  private formatGuestError(dumped: unknown): string {
    if (typeof dumped === 'string') return dumped;
    if (typeof dumped === 'object' && dumped !== null) {
      const rec = dumped as { name?: unknown; message?: unknown };
      const name = typeof rec.name === 'string' ? rec.name : 'Error';
      const msg = typeof rec.message === 'string' ? rec.message : JSON.stringify(dumped);
      return `${name}: ${msg}`;
    }
    return String(dumped);
  }

  private buildDisposedError(): SandboxExecResult {
    return {
      ok: false,
      logs: [],
      tweens: [],
      remoteEvents: [],
      stats: {
        cpuMs: 0,
        totalStudioCpuMs: this.totalStudioCpuMs,
        memoryAllocatedBytes: 0,
        interrupted: false,
        outOfMemory: false,
        errorMessage: 'تم إغلاق سياق السكربت (Context Disposed).',
      },
    };
  }
}
