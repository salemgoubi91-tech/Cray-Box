# Cray Box — Full Security Review (Stage 8)

## 1. QuickJS-WASM Sandbox Architecture & Escape Hardening

- **Client Execution (`src/script-vm/clientScriptWorker.ts`, `src/script-vm/clientScriptHost.ts`):**
  - Runs user scripts inside a dedicated **Web Worker** backed by `@jitl/quickjs-wasmfile-release-sync`, completely isolated from the main UI thread, DOM, React state, and Three.js internals.
  - Main-thread `ClientScriptHost` enforces RPC timeouts (`1500 ms`–`2500 ms`) with hard `worker.terminate()` fallback if a worker stops responding.
- **Server Execution (`server/scriptManager.ts`, `server/gameRoom.ts`, `server.ts`):**
  - Each room (`ServerScriptManager`) and Studio inspection call (`POST /api/studio/places/:placeId/run-script`) spins up an **isolated QuickJS WASM module & runtime** (`newQuickJSWASMModule()`) and disposes context + runtime deterministically on cleanup.
- **Allowed API Surface (`src/script-vm/sandboxVm.ts`):**
  - Read-only deeply frozen snapshots and strictly typed intents only: `Workspace`, `Players`, `ReplicatedStorage`, `RemoteEvent`, `Tween`, `Vector3`, plus captured `console`.
  - All `RemoteEvent.fire(name, payload)` payloads are strictly capped at `<= 1000` UTF-8 bytes and non-array plain JSON objects; Tweens are validated (`durationMs` clamped, `#RRGGBB` color regex, finite numeric bounds).
- **Blocked Globals & Prototype-Chain Escape Hardening:**
  - `window`, `document`, `fetch`, `fs`, `process`, `require`, `module`, `exports`, `global`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`, `importScripts`, `Buffer`, `Deno`, `Bun`, and `WebAssembly` are explicitly defined as non-writable, non-configurable `undefined` on `globalThis`.
  - `Function.prototype.constructor`, `AsyncFunction.prototype.constructor`, `GeneratorFunction.prototype.constructor`, and `AsyncGeneratorFunction.prototype.constructor` are locked before disabling `globalThis.eval` and `globalThis.Function`, blocking direct/indirect `eval(...)`, `new Function(...)`, `[].filter.constructor(...)`, `(async()=>{}).constructor(...)`, and `(function*(){}).constructor(...)`.
  - Host bridge callbacks (`__cb_*`) are captured inside a sealed bootstrap IIFE closure and immediately deleted from `globalThis`.
- **Resource & CPU Quotas:**
  - **Memory cap:** `32 MB` (`33,554,432` bytes) enforced via `runtime.setMemoryLimit`, interrupt-handler `memory_used_size` checks, and `16 MB` / `250k` single-shot allocation guards on `ArrayBuffer`, TypedArrays, `Array`, and `String.repeat`.
  - **Stack cap:** `512 KB` (`setMaxStackSize`).
  - **CPU limits:** Interrupts any execution exceeding `100 ms` per tick/step, plus cumulative `10,000 ms` (`10 s`) budget in `studio` mode.

## 2. Transport, Headers, CSP & Input Validation

- **HTTP Hardening Headers (`server.ts`):**
  - `app.disable('x-powered-by')`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups` (preserves OAuth popups & AI Studio preview iframe compatibility).
- **Content Security Policy (`index.html`):**
  - Enforces strict `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `'wasm-unsafe-eval'` for Rapier3D & QuickJS WASM, and `worker-src 'self' blob:` for Web Workers and Monaco.
- **Request Validation & Body Caps:**
  - Standard API routes limited to `express.json({ limit: '32kb' })`; Studio scene document routes capped at `2mb`.
  - All HTTP endpoints and WebSocket inbound packets parse through **Zod schemas** (`TicketRequestSchema`, `ClientWsMessageSchema`, `BuyRequestSchema`, `CreateStudioPlaceRequestSchema`, `SaveDraftRequestSchema`, `PublishPlaceRequestSchema`, `RunStudioScriptSchema`) with strict ID regex checks (`SAFE_ID_PATTERN`).

## 3. Server-Authoritative Physics, Economy & Publishing Controls

- **Multiplayer Auth & Physics (`server/ticket.ts`, `server/gameRoom.ts`, `server/movementValidator.ts`):**
  - WebSocket upgrades require short-lived HMAC-SHA256 signed tickets verified against replay (`jti`/`tid` consumption) and bound to `gameId`, `version`, and `roomId`.
  - Authoritative Rapier3D simulation validates speed, jump/gravity envelopes, and position deltas; unvalidated client coordinates are corrected with authoritative snaps.
  - Chat messages sanitize control characters, enforce rate limits (`1.2s` cooldown, `6/10s` sliding window), and block external URLs.
- **Economy Ledger (`server/economyStore.ts`):**
  - Zero-sum double-entry transactions (`idempotencyKey` deduplication), server-derived catalog prices and 70/30 splits, 3-day seller escrow holds, and server ownership verification prior to asset equip.
- **Studio & Publishing (`server/studioStore.ts`, `src/shared/studioSchemas.ts`):**
  - Owner-scoped access control (`ownerId` check returning HTTP `403` for non-owners).
  - Server-side `sanitizeAndStripPlaceDocument` recursively strips unauthorized keys, validates DataModel invariants (single root, zero cycles, minimum 1 enabled `SpawnLocation`), and emits SHA-256 checksummed immutable versions.
- **Firestore Security Rules (`firestore.rules`):**
  - Default-deny catch-all at top; PII isolated under `/users/{uid}/private/account`; usernames immutable; profile `role` and `balances` immutable from clients; avatar & outfit schemas strictly validated.

## 4. Automated Codebase Security Scan Results

- `innerHTML` / `dangerouslySetInnerHTML`: **0 occurrences** across `src/`, `server/`, and `server.ts`.
- `window.alert` / `window.open`: **0 occurrences**.
- Host-side `eval(...)` / `new Function(...)`: **0 occurrences** outside sandbox blocklists & unit test attack vectors.
- Hardcoded secrets / API keys: **0 occurrences** (`TICKET_SECRET` auto-generates ephemeral CSPRNG secret when unset in dev).
- TypeScript `any` (`: any` / `as any`): **0 occurrences** across application source.
- Regression & Security Suite: **44 / 44 unit tests passing** across Stages 1–8 (`node --test`).
