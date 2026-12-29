# Cray Box — Progress Log

### Current Stage
- **Stage 8 — Sandboxed scripting and hardening** (final stage completed — full security review & 44/44 unit tests passing)

## Completed Stages
- **Stage 1 — Scene format and 3D world**
  - `src/shared/logger.ts`, `src/shared/math.ts`
  - `src/scene-format/schema.ts`, `datamodel.ts`, `serializer.ts`, `sampleGenerator.ts`, `place.json` (152-node **Sunlit Courtyard**).
  - `src/client/`: `WorldEngine.ts`, `physicsWorld.ts`, `movement.ts`, `textures.ts`, `audio.ts`, `store.ts`, `GameViewport.tsx`, `GameHud.tsx`, `TouchControls.tsx`, `SceneJsonModal.tsx`.
  - `src/scene-format/schema.test.ts` (4/4) & `src/client/movement.test.ts` (5/5).
- **Stage 2 — Modular avatar**
  - `src/client/avatar/{schema,rigLayout,clothingTemplates,accessories,modularRig,avatar.test}.ts` + `AvatarEditorDrawer.tsx`.
  - `src/client/avatar/avatar.test.ts` (4/4).
- **Stage 3 — Accounts and social**
  - Provisioned Firebase project (`gen-lang-client-0864394693`, Firestore DB `ai-studio-readexecute-e7518455-5b26-42d0-9e07-bf96c4802476`) and deployed ESLint-clean `firestore.rules`.
  - `src/hub/{socialSchemas,firebase,socialService,AuthProvider,AppErrorBoundary,AccountSocialDrawer,social.test}.ts(x)`.
  - `src/hub/social.test.ts` (5/5).
- **Stage 4 — Authoritative multiplayer**
  - Full-stack Node entry `/server.ts` (Express + `ws` authoritative WebSocket server on `/ws/game` + Vite middlewares in dev / static `dist/` in prod, port `3000`).
  - `src/shared/mpProtocol.ts`, `server/{interfaces,ticket,chatFilter,movementValidator,serverPhysics,gameRoom,multiplayer.test}.ts`.
  - `src/client/multiplayer/{mpClient,remotePlayerVisual}.ts`, `src/client/components/MultiplayerDrawer.tsx`.
  - `server/multiplayer.test.ts` (4/4).
- **Stage 5 — Economy and marketplace**
  - `src/shared/economySchemas.ts`, `server/catalogSeed.ts`, `server/economyStore.ts`, `server/economy.test.ts`, `src/hub/{economyClient,AssetPreview3D,MarketplaceDrawer}.ts(x)`.
  - Wired into `server.ts`, `src/client/store.ts`, `src/client/GameViewport.tsx`, `src/client/components/GameHud.tsx`, `index.html`.
  - `server/economy.test.ts` (6/6).
  - Live HTTP E2E & Chromium verified (`1200 CB` starter bootstrap, double-buy race lock, idempotency replay, 30-day escrow release run twice with `Σ = 0`).
- **Stage 6 — Hub**
  - `src/shared/hubSchemas.ts`: Zod schemas for discovery feed, game detail, active friend sessions, room summaries, plus pure helpers (`computeTrendingScore`, `sortDiscoveryGames`, `filterVisibleGames`, `buildGameInviteUrl`).
  - `server/hubPlaces.ts`: `HubRegistry` serving 4 real, Zod-validated `PlaceDocument` worlds on the universal engine (`sunlit-courtyard`, `sky-bridge-obby`, `lantern-bazaar`, `prism-arena`) with real `visitCount` tracking and live `activePlayers` aggregation from `roomRegistry`.
  - `server/gameRoom.ts` & `server.ts`: Per-game `placeJson` passed into `ServerPhysicsWorld`, real visit increments on WS room join, and endpoints `GET /api/hub/games`, `GET /api/hub/games/:gameId`, `GET /api/hub/games/:gameId/scene`, `POST /api/hub/games/:gameId/visit`.
  - `src/hub/{hubClient,GameThumbArtwork,HubShell}.ts(x)`: Full-screen Arabic RTL discovery home with top nav (`المتجر` + live `CB`, `الأفاتار`, `الحساب والأصدقاء`), hero CTA, friends-playing strip, search/genre/sort controls (`players` / `visits` / `trending`), 4 procedural edge-to-edge SVG banners, and dedicated Game Page modal (live stats, active rooms, friends in game, linked game passes, copy invite link, one-click `العب الآن`).
  - Multi-world Play & invites wired through `src/client/{store,GameViewport}.ts(x)`, `src/client/components/{GameHud,MultiplayerDrawer}.tsx`, and `src/hub/AccountSocialDrawer.tsx` (joining a friend uses their real `gameId`, copied invite links carry `?game=&room=&autostart=1`, deep links wait for `WorldEngine` init without premature WS warnings, returning to Hub resets filter state cleanly).
  - `server/hub.test.ts` (4/4 passing; **32/32 total** across Stages 1–6).
  - Live HTTP + WebSocket E2E (9/9 passing): sort by visits, genre filter, Arabic search, all 4 scene JSON payloads, real WS join on `sky-bridge-obby` incrementing `visitCount` and promoting `#1` on `sort=players`, `friendsPlaying`/`friendsInGame`, disconnect returning to `0`, and `404` on unknown game.
  - Headless Chromium verified: desktop `1440×900` Hub grid, Game Page modal edge-to-edge SVG banner, Marketplace drawer with live 3D Golden Crown preview opened directly from Hub, one-click Play launching live 3D **Sky Bridge Obby**, deep link `?game=lantern-bazaar&autostart=1` launching live 3D **Lantern Bazaar**, mobile `390×844` Hub layout without overflow, proper `1200 CB` / `199 CB` LTR order, and `0` console errors / `0` warnings.
- **Stage 7 — Studio and publishing**
  - `src/shared/studioSchemas.ts`: Schemas (`StudioPlaceMeta`, `PublishedVersion`, create/save/publish requests), strict property whitelist sanitizer `sanitizeAndStripPlaceDocument`, `HistoryStack<T>` undo/redo engine, `LatencyQueue<T>` deterministic playtest latency queue, 5 procedural terrain stamp brushes (`buildTerrainStampNodes`), and `createStarterStudioPlace`.
  - `server/studioStore.ts` & `server/studio.test.ts`: `IStudioStore` + `InMemoryStudioStore` enforcing owner-only read/save/publish (`403` for non-owners), server-side property stripping, SHA-256 immutable `versionPayloads`, and immediate publishing into `HubRegistry.upsertPublishedGame`.
  - `server.ts` & `server/hubPlaces.ts`: Mounted `/api/studio/*` routes (`2mb` JSON limit) for place creation, draft saving, immutable publishing, and version history; added `'studio'` SVG thumbnail artwork in `src/shared/hubSchemas.ts` and `src/hub/GameThumbArtwork.tsx`.
  - `src/studio/{studioClient.ts,StudioViewport3D.ts,ScriptCodeEditor.tsx,StudioShell.tsx}`: Full Arabic RTL Studio IDE featuring Three.js viewport with `OrbitControls` + `TransformControls` (select/move/rotate/scale + 0.5m/15° snap), raycast selection, Explorer hierarchy with search/duplicate/delete, Properties + Lighting & Terrain Stamps + Versions Inspector, Output Console, local Vite-bundled Monaco script editor, Playtest mode running an isolated `WorldEngine` (`playtest: true`) with configurable simulated latency (`0–300 ms`), and one-click Publish-to-Hub flow.
  - `server/studio.test.ts` (6/6 passing; **38/38 total** across Stages 1–7).
  - Live HTTP E2E verified (`201` create, `403` for outsider GET/PUT/publish, `2` stripped injected properties on v1 publish, immutable v1 vs v2 SHA-256 hashes, live Hub catalog & scene verification).
  - Headless Chromium verified: creating `"قلعة البناة"`, inserting parts + meadow terrain stamp, Undo/Redo, switching to Monaco code editor, Playtest with `150 ms` simulated latency, publishing `v1.0.0`, launching directly into live 3D game (`Builders Citadel · 22 عقدة`), Hub catalog visibility with `studio` thumbnail artwork, and `0` console errors / `0` warnings.

- **Stage 8 — Sandboxed scripting and hardening**
  - `src/script-vm/{types.ts,sandboxVm.ts,clientScriptWorker.ts,clientScriptHost.ts,sandbox.test.ts}`: QuickJS-WASM sandbox running inside a dedicated Web Worker (`@jitl/quickjs-wasmfile-release-sync`) on client/Studio and inside isolated WASM contexts (`newQuickJSWASMModule()`) on the server.
  - Exposes ONLY frozen read-only `Workspace`, `Players`, `ReplicatedStorage`, `RemoteEvent`, `Tween`, `Vector3`, and captured `console`. Blocks `window`, `document`, `fetch`, `fs`, `process`, `require`, `module`, `exports`, `global`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`, `importScripts`, `Buffer`, `Deno`, `Bun`, `WebAssembly`, direct/indirect `eval`, `new Function`, and `.constructor` escapes on `Function`, `AsyncFunction`, `GeneratorFunction`, and `AsyncGeneratorFunction`.
  - Enforces `32 MB` memory limit per context (runtime memory limit + interrupt-handler heap tracking + `16 MB` / `250k` single-shot allocation guards), `512 KB` stack limit, `100 ms` per-tick interrupt, and `10 s` cumulative Studio execution limit.
  - `server/scriptManager.ts`, `server/gameRoom.ts`, `server.ts`, `src/studio/{studioClient.ts,StudioShell.tsx}`: Integrated room server scripts, owner-only Zod-validated `POST /api/studio/places/:placeId/run-script`, HTTP hardening headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`), and Studio Monaco **Run in Safe Worker** / **Check Isolated Server** controls + Playtest Worker execution.
  - `SECURITY_REVIEW.md`: Full codebase security audit (`0` `innerHTML`/`dangerouslySetInnerHTML`, `0` host `eval`/`new Function`, `0` `: any`/`as any`, `0` `window.alert`/`window.open`, `44/44` tests passing across Stages 1–8).

## Pending User Decisions
1. **Progressive creator revenue split formula (direct sales):** Proposed `30%` at `price <= 100` CrayBux scaling linearly up to `70%` at `price >= 1000` CrayBux (`creatorPct = 30 + Math.round(min(1, (price - 100) / 900) * 40)`), awaiting user approval.
2. **Firebase project ownership / `firebase-admin` IAM upgrade:** Required to swap `InMemoryEconomyStore` for a persistent `FirestoreAdminEconomyStore` across server restarts/instances.
3. **File storage backend:** Firebase Cloud Storage vs local `StorageAdapter` for persisting custom `.glb`/clothing uploads across sessions.

## Known Issues / Limits
- Ledger, inventory, resale listings, escrow holds, game passes, Hub visit counts, and Studio draft/version stores currently run in-memory (`InMemoryEconomyStore` / `HubRegistry` / `InMemoryStudioStore`) behind clean interfaces until `firebase-admin` IAM permissions are enabled for Firestore server persistence.
- Real payments and cash-out are intentionally NOT implemented (virtual **CrayBux** only).
- Progressive formula is clearly labeled in the UI as proposed / awaiting approval.
- Custom `.glb`/clothing uploads remain session-only until cloud file storage is attached.
- Friends-playing live feed requires an authenticated account with accepted friends (Stage 3) currently inside a multiplayer room (Stage 4); verified end-to-end via API/WebSocket with `friendUids`.
- Client-side `QuickJSSandbox` logs/tweens/events during Studio Playtest inspect and validate script logic in the Output Console without mutating authoritative server physics directly; full server-to-client script visual tween replication can build directly on top of the existing `SandboxTweenIntent` stream.
