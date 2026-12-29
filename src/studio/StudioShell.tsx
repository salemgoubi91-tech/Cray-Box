import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  Circle,
  Code2,
  Copy,
  Cpu,
  Eye,
  Focus,
  Folder,
  FolderPlus,
  History,
  Layers,
  Magnet,
  MapPin,
  MousePointer,
  Move,
  Play,
  Plus,
  Redo2,
  Rocket,
  RotateCw,
  Save,
  Maximize2,
  Search,
  ShieldCheck,
  Square,
  Sun,
  Terminal,
  Trash2,
  Triangle,
  Undo2,
  Wifi,
} from 'lucide-react';
import { DataModel } from '../scene-format/datamodel';
import type {
  LightNode,
  PartMaterial,
  PartNode,
  PartShape,
  PlaceDocument,
  SceneNode,
  ScriptNode,
  SpawnLocationNode,
} from '../scene-format/schema';
import type { GameGenre, GameVisibility } from '../shared/hubSchemas';
import {
  HistoryStack,
  LatencyQueue,
  buildTerrainStampNodes,
  createUuidClient,
  type PublishedVersion,
  type StudioPlaceMeta,
  type TerrainBrushKind,
} from '../shared/studioSchemas';
import { WorldEngine } from '../client/WorldEngine';
import { useClientStore } from '../client/store';
import { ClientScriptHost } from '../script-vm/clientScriptHost';
import {
  buildWorkspaceSnapshotFromPlace,
  type SandboxExecResult,
  type SandboxRunStats,
} from '../script-vm/types';
import { ScriptCodeEditor } from './ScriptCodeEditor';
import { StudioViewport3D, type StudioToolMode, type StudioTransformPatch } from './StudioViewport3D';
import {
  createStudioPlace,
  fetchStudioPlaceBundle,
  listMyStudioPlaces,
  publishStudioPlace,
  runStudioScriptOnServer,
  saveStudioDraft,
} from './studioClient';

interface StudioShellProps {
  onExitToHub: () => void;
  onPlayPublishedGame: (gameId: string) => void;
}

interface ConsoleEntry {
  id: string;
  level: 'info' | 'ok' | 'warn' | 'error';
  text: string;
  time: string;
}

const COLOR_SWATCHES = [
  '#f59e0b',
  '#38bdf8',
  '#4d7c0f',
  '#e11d48',
  '#14b8a6',
  '#cbd5e1',
  '#7c4a26',
  '#fde047',
  '#1e293b',
  '#ffffff',
];

const MATERIAL_OPTIONS: Array<{ value: PartMaterial; label: string }> = [
  { value: 'studs', label: 'مكعبات بارزة (Studs)' },
  { value: 'smooth_plastic', label: 'بلاستيك ناعم' },
  { value: 'plastic', label: 'بلاستيك' },
  { value: 'wood', label: 'خشب طبيعي' },
  { value: 'concrete', label: 'خرسانة وحجر' },
  { value: 'metal', label: 'معدن مصقول' },
  { value: 'glass', label: 'زجاج شفاف' },
  { value: 'grass', label: 'عشب طبيعي' },
  { value: 'water', label: 'ماء' },
  { value: 'neon', label: 'نيون مضيء' },
];

const TERRAIN_BRUSHES: Array<{ id: TerrainBrushKind; label: string; desc: string; hex: string }> = [
  { id: 'meadow_hill', label: 'تلة خضراء', desc: 'مصاطب عشبية متدرجة', hex: '#65a30d' },
  { id: 'sand_dune', label: 'كثيب رملي', desc: 'كثبان رملية دافئة', hex: '#e7c98e' },
  { id: 'stone_mesa', label: 'هضبة صخرية', desc: 'صخور مرتفعة متماسكة', hex: '#78716c' },
  { id: 'water_pond', label: 'بركة ماء', desc: 'حوض مائي بحواف حجرية', hex: '#38bdf8' },
  { id: 'brick_path', label: 'ممر حجري', desc: 'بلاطات طريق مستقيمة', hex: '#cbd5e1' },
];

const LIGHTING_PRESETS: Array<{
  id: string;
  label: string;
  env: Partial<PlaceDocument['environment']>;
}> = [
  {
    id: 'day',
    label: 'ظهيرة مشمسة',
    env: {
      skyTopColor: '#1d4ed8',
      skyHorizonColor: '#bae6fd',
      skyBottomColor: '#e0f2fe',
      fogColor: '#bae6fd',
      exposure: 1.02,
    },
  },
  {
    id: 'sunset',
    label: 'غروب دافئ',
    env: {
      skyTopColor: '#312e81',
      skyHorizonColor: '#fb923c',
      skyBottomColor: '#fed7aa',
      fogColor: '#fdba74',
      exposure: 0.94,
    },
  },
  {
    id: 'neon',
    label: 'ليل نيون',
    env: {
      skyTopColor: '#020617',
      skyHorizonColor: '#0f172a',
      skyBottomColor: '#1e1b4b',
      fogColor: '#0f172a',
      exposure: 0.85,
    },
  },
];

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function getCreatorIdentity(): { ownerId: string; ownerName: string } {
  const store = useClientStore.getState();
  if (store.authUid) {
    return {
      ownerId: store.authUid,
      ownerName:
        store.userProfile?.displayName ?? store.authDisplayName ?? 'مبدع Cray Box',
    };
  }
  const fallbackKey = 'craybox_studio_creator_id';
  let localId = '';
  try {
    localId = window.localStorage.getItem(fallbackKey) ?? '';
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(localId)) {
      localId = `creator_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(fallbackKey, localId);
    }
  } catch {
    localId = 'creator_local_demo';
  }
  return {
    ownerId: localId,
    ownerName: 'مبدع Cray Box',
  };
}

export const StudioShell: React.FC<StudioShellProps> = ({
  onExitToHub,
  onPlayPublishedGame,
}) => {
  const creator = useMemo(() => getCreatorIdentity(), []);

  const [placesList, setPlacesList] = useState<StudioPlaceMeta[]>([]);
  const [activeMeta, setActiveMeta] = useState<StudioPlaceMeta | null>(null);
  const [doc, setDoc] = useState<PlaceDocument | null>(null);
  const [versions, setVersions] = useState<PublishedVersion[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<StudioToolMode>('move');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | 'script'>('3d');
  const [inspectorTab, setInspectorTab] = useState<'props' | 'world' | 'versions'>('props');
  const [explorerFilter, setExplorerFilter] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [busyAction, setBusyAction] = useState<'loading' | 'saving' | 'publishing' | null>('loading');
  const [dirty, setDirty] = useState(false);

  // History for Undo/Redo
  const historyRef = useRef<HistoryStack<PlaceDocument> | null>(null);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  // Playtest + simulated latency queue
  const [isPlaytesting, setIsPlaytesting] = useState(false);
  const [simulatedLatencyMs, setSimulatedLatencyMs] = useState<number>(150);
  const [latencyStats, setLatencyStats] = useState({ pending: 0, delivered: 0, lastLagMs: 0 });
  const latencyQueueRef = useRef(new LatencyQueue<{ seq: number; sentAt: number }>());

  // Sandboxed QuickJS Script Runner (Stage 8)
  const workerHostRef = useRef<ClientScriptHost | null>(null);
  const [scriptRunning, setScriptRunning] = useState<'worker' | 'server' | null>(null);
  const [sandboxTelemetry, setSandboxTelemetry] = useState<SandboxRunStats | null>(null);

  // Modals
  const [showNewPlaceModal, setShowNewPlaceModal] = useState(false);
  const [newTitleAr, setNewTitleAr] = useState('جزيرة المغامرات');
  const [newTitleEn, setNewTitleEn] = useState('Adventure Island');
  const [newGenre, setNewGenre] = useState<GameGenre>('obby');
  const [newMaxPlayers, setNewMaxPlayers] = useState(20);
  const [newVisibility, setNewVisibility] = useState<GameVisibility>('public');

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishChangelog, setPublishChangelog] = useState('تحديث جديد وإضافة عناصر تفاعلية');
  const [publishVisibility, setPublishVisibility] = useState<GameVisibility>('public');
  const [lastPublishedSuccess, setLastPublishedSuccess] = useState<{
    gameId: string;
    versionLabel: string;
    strippedCount: number;
    sha256: string;
  } | null>(null);

  // Refs for WebGL canvases
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<StudioViewport3D | null>(null);
  const playtestContainerRef = useRef<HTMLDivElement | null>(null);
  const playtestEngineRef = useRef<WorldEngine | null>(null);
  const docRef = useRef<PlaceDocument | null>(null);
  docRef.current = doc;

  const appendLog = useCallback((level: ConsoleEntry['level'], text: string) => {
    setConsoleLogs((prev) => [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        level,
        text,
        time: nowTimeStr(),
      },
      ...prev.slice(0, 49),
    ]);
  }, []);

  const syncHistoryFlags = useCallback(() => {
    const stack = historyRef.current;
    setHistoryMeta({
      canUndo: stack?.canUndo() ?? false,
      canRedo: stack?.canRedo() ?? false,
    });
  }, []);

  useEffect(() => {
    return () => {
      workerHostRef.current?.dispose();
      workerHostRef.current = null;
    };
  }, []);

  const loadBundleIntoEditor = useCallback(
    (meta: StudioPlaceMeta, draft: PlaceDocument, placeVersions: PublishedVersion[]) => {
      workerHostRef.current?.dispose();
      workerHostRef.current = null;
      setSandboxTelemetry(null);

      setActiveMeta(meta);
      setDoc(draft);
      setVersions(placeVersions);
      setDirty(false);
      setPublishVisibility(meta.visibility);
      setLastPublishedSuccess(null);

      const folderExpanded: Record<string, boolean> = {};
      for (const n of draft.nodes) {
        if (n.className === 'Instance' || n.className === 'Folder' || n.className === 'Model') {
          folderExpanded[n.id] = true;
        }
      }
      setExpandedFolders(folderExpanded);

      historyRef.current = new HistoryStack(draft);
      syncHistoryFlags();

      const firstPart = draft.nodes.find((n) => n.className === 'Part');
      setSelectedNodeId(firstPart?.id ?? draft.rootId);
      setViewMode('3d');
      setIsPlaytesting(false);
    },
    [syncHistoryFlags],
  );

  // Initial load or auto-create first studio workspace for creator
  useEffect(() => {
    let cancelled = false;
    const bootstrapStudio = async (): Promise<void> => {
      setBusyAction('loading');
      try {
        const list = await listMyStudioPlaces(creator.ownerId);
        if (cancelled) return;
        setPlacesList(list);
        if (list.length > 0) {
          const bundle = await fetchStudioPlaceBundle(list[0]!.placeId, creator.ownerId);
          if (cancelled) return;
          loadBundleIntoEditor(bundle.meta, bundle.draft, bundle.versions);
          appendLog('ok', `تم تحميل المكان "${bundle.meta.titleAr}" (${bundle.draft.nodes.length} عقدة).`);
        } else {
          const created = await createStudioPlace({
            ownerId: creator.ownerId,
            ownerName: creator.ownerName,
            titleAr: 'مشروعي الأول',
            titleEn: 'My First World',
            descriptionAr: 'عالم مصمم عبر استوديو Cray Box مع بوابة انطلاق وعناصر تفاعلية.',
            genre: 'hangout',
            maxPlayers: 20,
            visibility: 'public',
            accentHex: '#f59e0b',
          });
          if (cancelled) return;
          setPlacesList([created.meta]);
          loadBundleIntoEditor(created.meta, created.draft, created.versions);
          appendLog('ok', `تم إنشاء مساحة العمل "${created.meta.titleAr}" بنجاح.`);
        }
      } catch (err) {
        if (!cancelled) {
          appendLog('error', err instanceof Error ? err.message : 'تعذر تحميل استوديو الإنشاء.');
        }
      } finally {
        if (!cancelled) setBusyAction(null);
      }
    };
    void bootstrapStudio();
    return () => {
      cancelled = true;
    };
  }, [appendLog, creator.ownerId, creator.ownerName, loadBundleIntoEditor]);

  const applyDocMutation = useCallback(
    (mutator: (draft: PlaceDocument) => PlaceDocument, logLabel?: string) => {
      const current = docRef.current;
      if (!current) return;
      const cloned = structuredClone(current);
      const nextDoc = mutator(cloned);
      // Validate cleanly with DataModel before committing
      const validated = DataModel.fromDocument(nextDoc).toDocument();
      if (!historyRef.current) {
        historyRef.current = new HistoryStack(validated);
      } else {
        historyRef.current.push(validated);
      }
      syncHistoryFlags();
      setDoc(validated);
      setDirty(true);
      if (logLabel) {
        appendLog('info', logLabel);
      }
    },
    [appendLog, syncHistoryFlags],
  );

  // Mount / tear down 3D StudioViewport3D when in 3d mode and not playtesting
  useEffect(() => {
    if (isPlaytesting || viewMode !== '3d' || !viewportContainerRef.current) {
      return;
    }
    const vp = new StudioViewport3D(viewportContainerRef.current, {
      onSelectNode: (id) => {
        setSelectedNodeId(id);
      },
      onCommitTransform: (patch: StudioTransformPatch) => {
        applyDocMutation((draft) => {
          const target = draft.nodes.find((n) => n.id === patch.nodeId);
          if (!target) return draft;
          if (target.className === 'Part') {
            target.position = patch.position;
            target.rotation = patch.rotation;
            if (patch.size) target.size = patch.size;
          } else if (target.className === 'SpawnLocation') {
            target.position = patch.position;
            target.rotation = patch.rotation;
            if (patch.size) target.size = patch.size;
          } else if (target.className === 'Light') {
            target.position = patch.position;
            target.rotation = patch.rotation;
          }
          return draft;
        }, 'تم تحديث الإحداثيات عبر أداة التحويل الثلاثية الأبعاد.');
      },
    });
    viewportRef.current = vp;
    if (docRef.current) {
      vp.setDocument(docRef.current);
      vp.setSelectedNode(selectedNodeId);
    }
    vp.setToolMode(toolMode);
    vp.setSnapEnabled(snapEnabled);

    return () => {
      viewportRef.current = null;
      vp.dispose();
    };
  }, [isPlaytesting, viewMode, applyDocMutation]);

  useEffect(() => {
    if (viewportRef.current && doc) {
      viewportRef.current.setDocument(doc);
    }
  }, [doc]);

  useEffect(() => {
    viewportRef.current?.setSelectedNode(selectedNodeId);
  }, [selectedNodeId]);

  useEffect(() => {
    viewportRef.current?.setToolMode(toolMode);
  }, [toolMode]);

  useEffect(() => {
    viewportRef.current?.setSnapEnabled(snapEnabled);
  }, [snapEnabled]);

  // Mount / tear down isolated Playtest WorldEngine with LatencyQueue simulation + QuickJS Worker scripts
  useEffect(() => {
    if (!isPlaytesting || !playtestContainerRef.current || !docRef.current) {
      return;
    }
    const queue = latencyQueueRef.current;
    queue.reset();
    setLatencyStats({ pending: 0, delivered: 0, lastLagMs: simulatedLatencyMs });

    const currentDoc = docRef.current;
    let engine: WorldEngine | null = null;
    let scriptHost: ClientScriptHost | null = null;
    let scriptTimer: number | null = null;
    let disposed = false;

    try {
      const model = DataModel.fromDocument(currentDoc);
      engine = new WorldEngine(playtestContainerRef.current, model, { playtest: true });
      playtestEngineRef.current = engine;
      let seq = 1;
      engine.setLocalInputCallback(() => {
        const now = performance.now();
        queue.schedule({ seq: seq++, sentAt: now }, simulatedLatencyMs, now);
      });
      void engine.init();
      appendLog(
        'ok',
        `بدأ وضع اختبار اللعب بمحاكاة زمن استجابة قدره ${simulatedLatencyMs} مللي ثانية.`,
      );

      const enabledScripts = currentDoc.nodes.filter(
        (n): n is ScriptNode => n.className === 'Script' && n.enabled,
      );
      if (enabledScripts.length > 0) {
        scriptHost = new ClientScriptHost();
        const hostRef = scriptHost;
        const playerSnap = {
          id: creator.ownerId,
          displayName: creator.ownerName,
          username: creator.ownerId.toLowerCase().slice(0, 20),
          isGuest: false,
          x: 0,
          y: 1.5,
          z: 6,
        };
        void (async () => {
          try {
            await hostRef.init({
              mode: 'studio',
              workspace: buildWorkspaceSnapshotFromPlace(currentDoc),
              players: [playerSnap],
              replicatedStorage: {
                placeId: currentDoc.id,
                placeName: currentDoc.name,
                schemaVersion: currentDoc.schemaVersion,
              },
            });
            if (disposed) return;

            for (const script of enabledScripts) {
              const evalRes = await hostRef.evalScript(script.source, `${script.name}.ts`);
              for (const entry of evalRes.logs) {
                appendLog(
                  entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info',
                  `[Worker/${script.name}] ${entry.text}`,
                );
              }
              if (!evalRes.ok && evalRes.stats.errorMessage) {
                appendLog('error', `[Worker/${script.name}] ${evalRes.stats.errorMessage}`);
              }
            }
            if (disposed) return;

            const joinRes = await hostRef.dispatchPlayerJoined(playerSnap);
            for (const entry of joinRes.logs) {
              appendLog(
                entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info',
                `[Worker] ${entry.text}`,
              );
            }

            let tickHalted = false;
            scriptTimer = window.setInterval(() => {
              if (disposed || tickHalted) return;
              void hostRef
                .dispatchTick(0.25)
                .then((tickRes) => {
                  if (disposed) return;
                  setSandboxTelemetry(tickRes.stats);
                  for (const entry of tickRes.logs) {
                    appendLog(
                      entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info',
                      `[Worker Tick] ${entry.text}`,
                    );
                  }
                  if (!tickRes.ok) {
                    tickHalted = true;
                    if (tickRes.stats.errorMessage) {
                      appendLog('error', `[Worker Tick] ${tickRes.stats.errorMessage}`);
                    }
                  }
                })
                .catch(() => {
                  tickHalted = true;
                });
            }, 250);
          } catch (err) {
            if (!disposed) {
              appendLog(
                'warn',
                `تعذر تشغيل عامل السكربت في اختبار اللعب: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        })();
      }
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'فشل تشغيل اختبار اللعب.');
      setIsPlaytesting(false);
    }

    const timer = window.setInterval(() => {
      const ready = queue.flushReady(performance.now());
      const lastItem = ready[ready.length - 1];
      setLatencyStats({
        pending: queue.pendingCount(),
        delivered: queue.flushedCount(),
        lastLagMs: lastItem ? Math.round(performance.now() - lastItem.sentAt) : simulatedLatencyMs,
      });
    }, 30);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      if (scriptTimer !== null) window.clearInterval(scriptTimer);
      scriptHost?.dispose();
      playtestEngineRef.current = null;
      engine?.dispose();
    };
  }, [isPlaytesting, simulatedLatencyMs, appendLog, creator.ownerId, creator.ownerName]);

  const handleUndo = useCallback(() => {
    const stack = historyRef.current;
    if (!stack || !stack.canUndo()) return;
    const prev = stack.undo();
    if (prev) {
      setDoc(prev);
      setDirty(true);
      syncHistoryFlags();
      appendLog('info', 'تم التراجع عن آخر تعديل (Undo).');
    }
  }, [appendLog, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    const stack = historyRef.current;
    if (!stack || !stack.canRedo()) return;
    const next = stack.redo();
    if (next) {
      setDoc(next);
      setDirty(true);
      syncHistoryFlags();
      appendLog('info', 'تمت إعادة التعديل (Redo).');
    }
  }, [appendLog, syncHistoryFlags]);

  const selectedNode = useMemo(
    () => doc?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [doc, selectedNodeId],
  );

  const scriptNodes = useMemo(
    () => (doc?.nodes.filter((n): n is ScriptNode => n.className === 'Script') ?? []),
    [doc],
  );

  const activeScript: ScriptNode | null = useMemo(() => {
    if (selectedNode?.className === 'Script') return selectedNode;
    return scriptNodes[0] ?? null;
  }, [selectedNode, scriptNodes]);

  const getInsertParentId = useCallback((): string => {
    if (!doc) return '';
    if (selectedNode) {
      if (selectedNode.className === 'Folder' || selectedNode.className === 'Instance' || selectedNode.className === 'Model') {
        return selectedNode.id;
      }
      if (selectedNode.parentId) return selectedNode.parentId;
    }
    return doc.rootId;
  }, [doc, selectedNode]);

  const handleInsertPart = (shape: PartShape, label: string, color = '#38bdf8') => {
    if (!doc) return;
    const newId = createUuidClient();
    const partCount = doc.nodes.filter((n) => n.className === 'Part').length + 1;
    const parentId = getInsertParentId();
    const offset = ((partCount % 5) - 2) * 2.2;

    const newPart: PartNode = {
      id: newId,
      className: 'Part',
      name: `${label}_${partCount}`,
      parentId,
      shape,
      position: { x: offset, y: 1.5, z: -2 },
      rotation: { x: 0, y: 0, z: 0 },
      size: shape === 'sphere' ? { x: 2, y: 2, z: 2 } : { x: 3, y: 1.5, z: 3 },
      color,
      material: 'studs',
      roughness: 0.6,
      metalness: 0.08,
      transparency: 0,
      anchored: true,
      canCollide: true,
      castShadow: true,
      receiveShadow: true,
      attributes: {},
      tags: [],
    };
    applyDocMutation((d) => {
      d.nodes.push(newPart);
      return d;
    }, `تم إدراج العنصر "${newPart.name}".`);
    setSelectedNodeId(newId);
    setViewMode('3d');
  };

  const handleInsertLight = () => {
    if (!doc) return;
    const newId = createUuidClient();
    const parentId = doc.nodes.find((n) => n.className === 'Folder' && n.name === 'Lighting')?.id ?? doc.rootId;
    const light: LightNode = {
      id: newId,
      className: 'Light',
      name: `PointLight_${doc.nodes.length}`,
      parentId,
      lightType: 'point',
      color: '#fde047',
      intensity: 2.5,
      range: 28,
      angle: 0.6,
      penumbra: 0.35,
      position: { x: 0, y: 5, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      castShadow: false,
      enabled: true,
      attributes: {},
      tags: [],
    };
    applyDocMutation((d) => {
      d.nodes.push(light);
      return d;
    }, `تمت إضافة مصدر إضاءة "${light.name}".`);
    setSelectedNodeId(newId);
    setViewMode('3d');
  };

  const handleInsertSpawn = () => {
    if (!doc) return;
    const newId = createUuidClient();
    const spawn: SpawnLocationNode = {
      id: newId,
      className: 'SpawnLocation',
      name: `Spawn_${doc.nodes.filter((n) => n.className === 'SpawnLocation').length + 1}`,
      parentId: getInsertParentId(),
      position: { x: 0, y: 0.34, z: 6 },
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
    applyDocMutation((d) => {
      d.nodes.push(spawn);
      return d;
    }, `تمت إضافة نقطة ظهور "${spawn.name}".`);
    setSelectedNodeId(newId);
    setViewMode('3d');
  };

  const handleInsertScript = () => {
    if (!doc) return;
    const newId = createUuidClient();
    const scriptsParent =
      doc.nodes.find((n) => n.className === 'Folder' && n.name === 'Scripts')?.id ?? doc.rootId;
    const count = scriptNodes.length + 1;
    const scriptNode: ScriptNode = {
      id: newId,
      className: 'Script',
      name: `Script_${count}`,
      parentId: scriptsParent,
      scriptType: 'server',
      enabled: true,
      source: [
        `// ${doc.name} - Script_${count}`,
        'export function onTick(dt) {',
        '  // Place logic runs safely in Stage 8 sandbox',
        '}',
      ].join('\n'),
      attributes: {},
      tags: [],
    };
    applyDocMutation((d) => {
      d.nodes.push(scriptNode);
      return d;
    }, `تم إنشاء سكربت "${scriptNode.name}" وفتحه في محرر Monaco.`);
    setSelectedNodeId(newId);
    setViewMode('script');
  };

  const handleInsertFolder = () => {
    if (!doc) return;
    const newId = createUuidClient();
    applyDocMutation((d) => {
      d.nodes.push({
        id: newId,
        className: 'Folder',
        name: `Folder_${d.nodes.length}`,
        parentId: doc.rootId,
        attributes: {},
        tags: [],
      });
      return d;
    }, 'تم إنشاء مجلد جديد في المستكشف.');
    setExpandedFolders((prev) => ({ ...prev, [newId]: true }));
    setSelectedNodeId(newId);
  };

  const handleStampTerrain = (brush: TerrainBrushKind, labelAr: string) => {
    if (!doc) return;
    const terrainParent =
      doc.nodes.find((n) => n.className === 'Folder' && n.name === 'Terrain')?.id ?? doc.rootId;
    const existingTerrainCount = doc.nodes.filter((n) => n.tags.includes('terrain')).length;
    const cx = ((existingTerrainCount % 3) - 1) * 11;
    const cz = -12 - Math.floor(existingTerrainCount / 3) * 8;
    const parts = buildTerrainStampNodes(brush, terrainParent, cx, 0, cz);
    applyDocMutation((d) => {
      d.nodes.push(...parts);
      return d;
    }, `تم طبع تضاريس "${labelAr}" (${parts.length} أجزاء) عند (${cx}, 0, ${cz}).`);
    setSelectedNodeId(parts[0]?.id ?? null);
    setViewMode('3d');
  };

  const handleDeleteSelected = () => {
    if (!doc || !selectedNode) return;
    if (selectedNode.id === doc.rootId) {
      appendLog('warn', 'لا يمكن حذف العقدة الجذرية Workspace.');
      return;
    }
    if (selectedNode.className === 'SpawnLocation') {
      const activeSpawns = doc.nodes.filter((n) => n.className === 'SpawnLocation' && n.enabled);
      if (activeSpawns.length <= 1) {
        appendLog('warn', 'يجب الإبقاء على نقطة ظهور (SpawnLocation) واحدة مفعلة على الأقل.');
        return;
      }
    }
    const targetId = selectedNode.id;
    const targetName = selectedNode.name;
    applyDocMutation((d) => {
      const model = DataModel.fromDocument(d);
      model.removeNode(targetId);
      return model.toDocument();
    }, `تم حذف "${targetName}" وعناصره الفرعية.`);
    setSelectedNodeId(doc.rootId);
  };

  const handleDuplicateSelected = () => {
    if (!doc || !selectedNode || selectedNode.id === doc.rootId) return;
    if (selectedNode.className !== 'Part' && selectedNode.className !== 'Script') {
      appendLog('info', 'النسخ السريع مدعوم لعناصر Part و Script.');
      return;
    }
    const copy = structuredClone(selectedNode);
    copy.id = createUuidClient();
    copy.name = `${copy.name}_نسخة`;
    if (copy.className === 'Part') {
      copy.position.x += 2;
    }
    applyDocMutation((d) => {
      d.nodes.push(copy);
      return d;
    }, `تم استنساخ "${selectedNode.name}".`);
    setSelectedNodeId(copy.id);
  };

  const handleSwitchPlace = async (placeId: string) => {
    if (!placeId || placeId === activeMeta?.placeId) return;
    setBusyAction('loading');
    try {
      const bundle = await fetchStudioPlaceBundle(placeId, creator.ownerId);
      loadBundleIntoEditor(bundle.meta, bundle.draft, bundle.versions);
      appendLog('ok', `تم التبديل إلى المكان "${bundle.meta.titleAr}".`);
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'فشل تحميل المكان.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateNewPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('saving');
    try {
      const bundle = await createStudioPlace({
        ownerId: creator.ownerId,
        ownerName: creator.ownerName,
        titleAr: newTitleAr,
        titleEn: newTitleEn,
        descriptionAr: `عالم من إبداع ${creator.ownerName} عبر استوديو Cray Box.`,
        genre: newGenre,
        maxPlayers: newMaxPlayers,
        visibility: newVisibility,
        accentHex: '#f59e0b',
      });
      setPlacesList((prev) => [bundle.meta, ...prev]);
      loadBundleIntoEditor(bundle.meta, bundle.draft, bundle.versions);
      setShowNewPlaceModal(false);
      appendLog('ok', `تم إنشاء مكان جديد "${bundle.meta.titleAr}" (${bundle.meta.placeId}).`);
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'تعذر إنشاء المكان الجديد.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDraft = async () => {
    if (!activeMeta || !doc) return;
    setBusyAction('saving');
    try {
      const saved = await saveStudioDraft(activeMeta.placeId, {
        ownerId: creator.ownerId,
        rawDocument: doc,
      });
      setActiveMeta(saved.meta);
      setDoc(saved.draft);
      setVersions(saved.versions);
      setPlacesList((prev) => prev.map((p) => (p.placeId === saved.meta.placeId ? saved.meta : p)));
      setDirty(false);
      appendLog('ok', `تم حفظ المسودة "${saved.meta.titleAr}" والتحقق من المخطط.`);
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'فشل حفظ المسودة.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublishConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMeta || !doc) return;
    setBusyAction('publishing');
    try {
      const res = await publishStudioPlace(activeMeta.placeId, {
        ownerId: creator.ownerId,
        changelogAr: publishChangelog,
        visibility: publishVisibility,
        rawDocument: doc,
      });
      const updatedBundle = await fetchStudioPlaceBundle(activeMeta.placeId, creator.ownerId);
      setActiveMeta(updatedBundle.meta);
      setDoc(updatedBundle.draft);
      setVersions(updatedBundle.versions);
      setPlacesList((prev) =>
        prev.map((p) => (p.placeId === updatedBundle.meta.placeId ? updatedBundle.meta : p)),
      );
      setDirty(false);
      setInspectorTab('versions');
      setLastPublishedSuccess({
        gameId: res.listing.id,
        versionLabel: res.version.versionLabel,
        strippedCount: res.version.strippedPropertiesCount,
        sha256: res.version.sha256,
      });
      appendLog(
        'ok',
        `تم نشر الإصدار ${res.version.versionLabel} بنجاح إلى مركز الألعاب (${res.listing.id}) · خصائص منقاة: ${res.version.strippedPropertiesCount}.`,
      );
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'فشل نشر المكان.');
    } finally {
      setBusyAction(null);
    }
  };

  const logSandboxResult = useCallback(
    (originLabel: string, res: SandboxExecResult) => {
      setSandboxTelemetry(res.stats);
      for (const entry of res.logs) {
        appendLog(
          entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info',
          `[${originLabel}] ${entry.text}`,
        );
      }
      for (const tw of res.tweens) {
        appendLog(
          'info',
          `[${originLabel}/Tween] ${tw.partName} (${tw.durationMs}ms${tw.color ? `, ${tw.color}` : ''})`,
        );
      }
      for (const ev of res.remoteEvents) {
        appendLog('info', `[${originLabel}/RemoteEvent] ${ev.name}: ${JSON.stringify(ev.payload)}`);
      }
      const memMb = (res.stats.memoryAllocatedBytes / (1024 * 1024)).toFixed(2);
      if (!res.ok && res.stats.errorMessage) {
        appendLog('error', `[${originLabel}] ${res.stats.errorMessage}`);
      } else {
        appendLog(
          'ok',
          `[${originLabel}] اكتمل التنفيذ بأمان · CPU ${res.stats.cpuMs}ms · ذاكرة ${memMb}MB / 32MB`,
        );
      }
    },
    [appendLog],
  );

  const handleRunScriptInWorker = async () => {
    if (!doc || !activeScript || scriptRunning) return;
    setScriptRunning('worker');
    const playerSnap = {
      id: creator.ownerId,
      displayName: creator.ownerName,
      username: creator.ownerId.toLowerCase().slice(0, 20),
      isGuest: false,
      x: 0,
      y: 1.5,
      z: 6,
    };
    try {
      const workspace = buildWorkspaceSnapshotFromPlace(doc);
      if (!workerHostRef.current) {
        const host = new ClientScriptHost();
        await host.init({
          mode: 'studio',
          workspace,
          players: [playerSnap],
          replicatedStorage: {
            placeId: activeMeta?.placeId ?? doc.id,
            placeName: doc.name,
            schemaVersion: doc.schemaVersion,
          },
        });
        workerHostRef.current = host;
      } else {
        await workerHostRef.current.updateWorldState({ workspace, players: [playerSnap] });
      }

      const evalRes = await workerHostRef.current.evalScript(
        activeScript.source,
        `${activeScript.name}.ts`,
      );
      if (!evalRes.ok) {
        logSandboxResult(`Worker/${activeScript.name}`, evalRes);
        return;
      }

      const joinRes = await workerHostRef.current.dispatchPlayerJoined(playerSnap);
      logSandboxResult(`Worker/${activeScript.name}`, {
        ok: joinRes.ok,
        logs: [...evalRes.logs, ...joinRes.logs],
        tweens: [...evalRes.tweens, ...joinRes.tweens],
        remoteEvents: [...evalRes.remoteEvents, ...joinRes.remoteEvents],
        stats: {
          ...joinRes.stats,
          cpuMs: evalRes.stats.cpuMs + joinRes.stats.cpuMs,
        },
      });
    } catch (err) {
      workerHostRef.current?.dispose();
      workerHostRef.current = null;
      appendLog(
        'error',
        `[Worker] ${err instanceof Error ? err.message : 'تم إيقاف تنفيذ السكربت في الصندوق الآمن.'}`,
      );
    } finally {
      setScriptRunning(null);
    }
  };

  const handleRunScriptOnServer = async () => {
    if (!doc || !activeMeta || !activeScript || scriptRunning) return;
    setScriptRunning('server');
    try {
      const res = await runStudioScriptOnServer(activeMeta.placeId, {
        ownerId: creator.ownerId,
        scriptName: activeScript.name,
        source: activeScript.source,
        rawDocument: doc,
      });
      logSandboxResult(`خادم معزول/${activeScript.name}`, res);
    } catch (err) {
      appendLog(
        'error',
        `[خادم معزول] ${err instanceof Error ? err.message : 'فشل تشغيل السكربت المعزول على الخادم.'}`,
      );
    } finally {
      setScriptRunning(null);
    }
  };

  // Recursive Explorer tree rendering
  const childrenByParent = useMemo(() => {
    const map = new Map<string, SceneNode[]>();
    if (!doc) return map;
    for (const node of doc.nodes) {
      if (node.parentId) {
        const arr = map.get(node.parentId) ?? [];
        arr.push(node);
        map.set(node.parentId, arr);
      }
    }
    return map;
  }, [doc]);

  const filterLower = explorerFilter.trim().toLowerCase();

  const renderTreeNodes = (parentId: string, depth: number): React.ReactNode => {
    const children = childrenByParent.get(parentId) ?? [];
    return children.map((node) => {
      const sub = childrenByParent.get(node.id) ?? [];
      const isBranch = sub.length > 0 || node.className === 'Folder' || node.className === 'Model';
      const isExpanded = expandedFolders[node.id] ?? true;
      const matchesFilter =
        !filterLower ||
        node.name.toLowerCase().includes(filterLower) ||
        node.className.toLowerCase().includes(filterLower);

      if (filterLower && !matchesFilter && sub.length === 0) {
        return null;
      }

      const isSelected = node.id === selectedNodeId;
      return (
        <div key={node.id}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setSelectedNodeId(node.id);
              if (node.className === 'Script') {
                setViewMode('script');
              }
            }}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') setSelectedNodeId(node.id);
            }}
            style={{ paddingRight: `${depth * 14 + 8}px` }}
            className={`flex cursor-pointer items-center justify-between gap-1.5 rounded py-1 pl-2 text-xs transition ${
              isSelected
                ? 'bg-amber-500/20 font-semibold text-amber-200 ring-1 ring-amber-400/50'
                : 'text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {isBranch ? (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setExpandedFolders((p) => ({ ...p, [node.id]: !isExpanded }));
                  }}
                  className="text-[10px] text-slate-400 hover:text-white"
                  aria-label="توسيع أو طي"
                >
                  {isExpanded ? '▾' : '◂'}
                </button>
              ) : (
                <span className="w-2.5" />
              )}
              {node.className === 'Folder' || node.className === 'Instance' ? (
                <Folder className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              ) : node.className === 'Light' ? (
                <Sun className="h-3.5 w-3.5 shrink-0 text-yellow-300" />
              ) : node.className === 'SpawnLocation' ? (
                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              ) : node.className === 'Script' ? (
                <Code2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <Box className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              )}
              <span className="truncate">{node.name}</span>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-500">{node.className}</span>
          </div>
          {isBranch && isExpanded && renderTreeNodes(node.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div
      dir="rtl"
      data-testid="studio-shell"
      className="fixed inset-0 z-40 flex flex-col bg-slate-950 text-slate-100"
    >
      {/* Top Studio Header Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="studio-hub-btn"
            onClick={onExitToHub}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            العودة للمركز
          </button>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1">
            <span className="text-xs font-extrabold text-amber-400">Cray Box Studio</span>
            <select
              aria-label="اختيار المكان"
              data-testid="studio-place-select"
              value={activeMeta?.placeId ?? ''}
              onChange={(e) => void handleSwitchPlace(e.target.value)}
              className="rounded bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white outline-none"
            >
              {placesList.map((p) => (
                <option key={p.placeId} value={p.placeId}>
                  {p.titleAr} {p.latestVersionLabel ? `(${p.latestVersionLabel})` : '(مسودة)'}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="studio-new-place-btn"
              onClick={() => setShowNewPlaceModal(true)}
              className="flex items-center gap-1 rounded bg-sky-600 px-2 py-1 text-[11px] font-bold text-white transition hover:bg-sky-500"
            >
              <Plus className="h-3 w-3" />
              مكان جديد
            </button>
          </div>

          {/* Transform Tools */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
            {(
              [
                { id: 'select', label: 'تحديد', Icon: MousePointer },
                { id: 'move', label: 'تحريك', Icon: Move },
                { id: 'rotate', label: 'تدوير', Icon: RotateCw },
                { id: 'scale', label: 'تحجيم', Icon: Maximize2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                data-testid={`studio-tool-${id}`}
                onClick={() => setToolMode(id)}
                className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${
                  toolMode === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setSnapEnabled((s) => !s)}
              className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition ${
                snapEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
              title="التقاط الشبكة 0.5 متر / 15 درجة"
            >
              <Magnet className="h-3.5 w-3.5" />
              <span className="hidden md:inline">التقاط</span>
            </button>

            <button
              type="button"
              onClick={() => selectedNodeId && viewportRef.current?.focusNode(selectedNodeId)}
              disabled={!selectedNodeId || isPlaytesting}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 disabled:opacity-40"
              title="تركيز الكاميرا على العنصر المحدد"
            >
              <Focus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Undo / Redo */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="studio-undo-btn"
              onClick={handleUndo}
              disabled={!historyMeta.canUndo || isPlaytesting}
              className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800 disabled:opacity-35"
              title="تراجع"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="studio-redo-btn"
              onClick={handleRedo}
              disabled={!historyMeta.canRedo || isPlaytesting}
              className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800 disabled:opacity-35"
              title="إعادة"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Playtest & Publish Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300">
            <Wifi className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden lg:inline">كمون الاختبار:</span>
            <select
              data-testid="studio-latency-select"
              value={simulatedLatencyMs}
              onChange={(e) => setSimulatedLatencyMs(Number(e.target.value))}
              className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-xs text-sky-300 outline-none"
            >
              <option value={0}>0 ms</option>
              <option value={80}>80 ms</option>
              <option value={150}>150 ms</option>
              <option value={300}>300 ms</option>
            </select>
          </label>

          <button
            type="button"
            data-testid="studio-playtest-btn"
            onClick={() => setIsPlaytesting((p) => !p)}
            disabled={!doc}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              isPlaytesting
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isPlaytesting ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                إيقاف الاختبار
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                اختبار اللعب
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="studio-save-btn"
            onClick={() => void handleSaveDraft()}
            disabled={busyAction !== null || !activeMeta}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5 text-amber-400" />
            {dirty ? 'حفظ*' : 'حفظ'}
          </button>

          <button
            type="button"
            data-testid="studio-publish-btn"
            onClick={() => {
              setLastPublishedSuccess(null);
              setShowPublishModal(true);
            }}
            disabled={busyAction !== null || !activeMeta}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
          >
            <Rocket className="h-3.5 w-3.5" />
            نشر الإصدار
          </button>
        </div>
      </header>

      {/* Secondary Strip: Mode Switch + Quick Insert Palette */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="studio-mode-3d"
            onClick={() => setViewMode('3d')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
              viewMode === '3d'
                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            منفذ العرض 3D
          </button>
          <button
            type="button"
            data-testid="studio-mode-script"
            onClick={() => setViewMode('script')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
              viewMode === 'script'
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            محرر الكود (Monaco)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="ml-1 text-[11px] text-slate-400">إدراج سريع:</span>
          <button
            type="button"
            data-testid="studio-insert-box"
            onClick={() => handleInsertPart('box', 'Block', '#38bdf8')}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <Box className="h-3 w-3 text-sky-400" />
            مكعب
          </button>
          <button
            type="button"
            onClick={() => handleInsertPart('sphere', 'Orb', '#e11d48')}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <Circle className="h-3 w-3 text-rose-400" />
            كرة
          </button>
          <button
            type="button"
            onClick={() => handleInsertPart('wedge', 'Ramp', '#14b8a6')}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <Triangle className="h-3 w-3 text-teal-400" />
            منحدر
          </button>
          <button
            type="button"
            onClick={handleInsertLight}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <Sun className="h-3 w-3 text-yellow-300" />
            إضاءة
          </button>
          <button
            type="button"
            onClick={handleInsertSpawn}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <MapPin className="h-3 w-3 text-amber-400" />
            نقطة ظهور
          </button>
          <button
            type="button"
            data-testid="studio-insert-script"
            onClick={handleInsertScript}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <Code2 className="h-3 w-3 text-emerald-400" />
            سكربت
          </button>
          <button
            type="button"
            onClick={handleInsertFolder}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            <FolderPlus className="h-3 w-3 text-slate-300" />
            مجلد
          </button>
        </div>
      </div>

      {/* Main 3-Pane IDE Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Right Dock: Explorer Tree */}
        <aside className="flex w-60 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95 lg:w-64">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Layers className="h-3.5 w-3.5 text-amber-400" />
              مستكشف المشهد
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDuplicateSelected}
                disabled={!selectedNode || selectedNode.id === doc?.rootId}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                title="نسخ العنصر"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                disabled={!selectedNode || selectedNode.id === doc?.rootId}
                className="rounded p-1 text-slate-400 hover:bg-rose-950 hover:text-rose-300 disabled:opacity-30"
                title="حذف العنصر"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="border-b border-slate-800 p-2">
            <div className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2 py-1">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={explorerFilter}
                onChange={(e) => setExplorerFilter(e.target.value)}
                placeholder="بحث في العناصر..."
                className="w-full bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {doc ? (
              <div>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedNodeId(doc.rootId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setSelectedNodeId(doc.rootId);
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs font-bold ${
                    selectedNodeId === doc.rootId
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span>Workspace ({doc.nodes.length})</span>
                  <span className="font-mono text-[10px] text-slate-500">Root</span>
                </div>
                {renderTreeNodes(doc.rootId, 1)}
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">جاري تحميل المشهد...</div>
            )}
          </div>
        </aside>

        {/* Center Canvas: 3D Viewport / Monaco Editor / Playtest */}
        <main className="relative min-w-0 flex-1 bg-slate-950">
          {isPlaytesting ? (
            <div className="relative h-full w-full" data-testid="studio-playtest-stage">
              <div ref={playtestContainerRef} className="h-full w-full" />
              <div className="pointer-events-auto absolute top-3 right-3 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/40 bg-slate-950/90 px-3 py-2 text-xs shadow-xl">
                <span className="font-bold text-emerald-300">وضع اختبار اللعب المباشر</span>
                <span className="font-mono text-sky-300">
                  الكمون المحاكى: {simulatedLatencyMs}ms
                </span>
                <span className="font-mono text-slate-300">
                  بانتظار التسليم: {latencyStats.pending} · تم تسليم: {latencyStats.delivered}
                </span>
                <button
                  type="button"
                  onClick={() => playtestEngineRef.current?.resetCharacterToSpawn(true)}
                  className="rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  إعادة التموضع
                </button>
              </div>
            </div>
          ) : viewMode === 'script' ? (
            activeScript ? (
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="اختيار السكربت"
                      data-testid="studio-script-select"
                      value={activeScript.id}
                      onChange={(e) => setSelectedNodeId(e.target.value)}
                      className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-white outline-none"
                    >
                      {scriptNodes.map((sn) => (
                        <option key={sn.id} value={sn.id}>
                          {sn.name}.ts ({sn.scriptType})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      data-testid="studio-run-worker-btn"
                      onClick={() => void handleRunScriptInWorker()}
                      disabled={scriptRunning !== null}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white transition hover:bg-emerald-500 disabled:opacity-45"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {scriptRunning === 'worker' ? 'جاري التنفيذ...' : 'تشغيل في الصندوق الآمن (Worker)'}
                    </button>

                    <button
                      type="button"
                      data-testid="studio-run-server-btn"
                      onClick={() => void handleRunScriptOnServer()}
                      disabled={scriptRunning !== null || !activeMeta}
                      className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-45"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {scriptRunning === 'server' ? 'جاري الفحص...' : 'فحص الخادم المعزول'}
                    </button>
                  </div>

                  {sandboxTelemetry && (
                    <div
                      data-testid="studio-sandbox-stats"
                      className="flex items-center gap-2 font-mono text-[11px] text-slate-300"
                    >
                      <Cpu className="h-3.5 w-3.5 text-amber-400" />
                      <span dir="ltr">CPU {sandboxTelemetry.cpuMs}ms</span>
                      <span>·</span>
                      <span>الاستوديو {sandboxTelemetry.totalStudioCpuMs}/10000ms</span>
                      <span>·</span>
                      <span dir="ltr">
                        {(sandboxTelemetry.memoryAllocatedBytes / (1024 * 1024)).toFixed(2)}/32 MB
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-h-0 flex-1">
                  <ScriptCodeEditor
                    scriptId={activeScript.id}
                    scriptName={activeScript.name}
                    scriptType={activeScript.scriptType}
                    value={activeScript.source}
                    onChange={(nextSource) => {
                      applyDocMutation((d) => {
                        const target = d.nodes.find((n) => n.id === activeScript.id);
                        if (target && target.className === 'Script') {
                          target.source = nextSource;
                        }
                        return d;
                      });
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
                <Code2 className="h-10 w-10 text-emerald-400" />
                <p className="text-sm">لا يوجد سكربت محدد حالياً في المشهد.</p>
                <button
                  type="button"
                  onClick={handleInsertScript}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  إنشاء سكربت جديد
                </button>
              </div>
            )
          ) : (
            <div className="relative h-full w-full">
              <div ref={viewportContainerRef} className="h-full w-full" />
              <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-1.5 text-[11px] text-slate-300">
                اسحب للتدوير · عجلة الفأرة للتكبير · انقر على أي جزء لتحديده وتحريكه
              </div>
            </div>
          )}
        </main>

        {/* Left Dock: Properties, Lighting & Terrain, Versions */}
        <aside className="flex w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/95 lg:w-80">
          <div className="grid grid-cols-3 border-b border-slate-800 text-xs font-semibold">
            <button
              type="button"
              data-testid="studio-tab-props"
              onClick={() => setInspectorTab('props')}
              className={`py-2.5 transition ${
                inspectorTab === 'props'
                  ? 'border-b-2 border-amber-400 bg-slate-800/60 text-amber-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              الخصائص
            </button>
            <button
              type="button"
              data-testid="studio-tab-world"
              onClick={() => setInspectorTab('world')}
              className={`py-2.5 transition ${
                inspectorTab === 'world'
                  ? 'border-b-2 border-amber-400 bg-slate-800/60 text-amber-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              الإضاءة والتضاريس
            </button>
            <button
              type="button"
              data-testid="studio-tab-versions"
              onClick={() => setInspectorTab('versions')}
              className={`py-2.5 transition ${
                inspectorTab === 'versions'
                  ? 'border-b-2 border-amber-400 bg-slate-800/60 text-amber-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              الإصدارات ({versions.length})
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 text-xs">
            {inspectorTab === 'props' && (
              <>
                {!selectedNode ? (
                  <p className="text-slate-400">اختر عنصراً من المشهد أو المستكشف لتعديل خصائصه.</p>
                ) : (
                  <>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="mb-1 text-[11px] text-slate-400">
                        الفئة: <span className="font-mono text-amber-300">{selectedNode.className}</span>
                      </div>
                      <label className="block text-[11px] text-slate-400">الاسم</label>
                      <input
                        type="text"
                        value={selectedNode.name}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (!v.trim()) return;
                          applyDocMutation((d) => {
                            const t = d.nodes.find((n) => n.id === selectedNode.id);
                            if (t) t.name = v.slice(0, 60);
                            return d;
                          });
                        }}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none focus:border-amber-400"
                      />
                    </div>

                    {(selectedNode.className === 'Part' ||
                      selectedNode.className === 'SpawnLocation' ||
                      selectedNode.className === 'Light') && (
                      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="font-bold text-slate-200">الموقع (Position)</div>
                        <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                          {(['x', 'y', 'z'] as const).map((axis) => (
                            <label key={axis} className="block">
                              <span className="block text-[10px] text-slate-400 uppercase">{axis}</span>
                              <input
                                type="number"
                                step={0.5}
                                value={selectedNode.position[axis]}
                                onChange={(e) => {
                                  const num = Number(e.target.value);
                                  if (!Number.isFinite(num)) return;
                                  applyDocMutation((d) => {
                                    const t = d.nodes.find((n) => n.id === selectedNode.id);
                                    if (
                                      t &&
                                      (t.className === 'Part' ||
                                        t.className === 'SpawnLocation' ||
                                        t.className === 'Light')
                                    ) {
                                      t.position[axis] = num;
                                    }
                                    return d;
                                  });
                                }}
                                className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono text-xs text-white"
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {(selectedNode.className === 'Part' || selectedNode.className === 'SpawnLocation') && (
                      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="font-bold text-slate-200">الأبعاد (Size)</div>
                        <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                          {(['x', 'y', 'z'] as const).map((axis) => (
                            <label key={axis} className="block">
                              <span className="block text-[10px] text-slate-400 uppercase">{axis}</span>
                              <input
                                type="number"
                                step={0.5}
                                min={0.2}
                                value={selectedNode.size[axis]}
                                onChange={(e) => {
                                  const num = Math.max(0.2, Number(e.target.value));
                                  if (!Number.isFinite(num)) return;
                                  applyDocMutation((d) => {
                                    const t = d.nodes.find((n) => n.id === selectedNode.id);
                                    if (t && (t.className === 'Part' || t.className === 'SpawnLocation')) {
                                      t.size[axis] = num;
                                    }
                                    return d;
                                  });
                                }}
                                className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono text-xs text-white"
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedNode.className === 'Part' && (
                      <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="font-bold text-slate-200">المظهر والفيزياء</div>

                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">الخامة (Material)</label>
                          <select
                            value={selectedNode.material}
                            onChange={(e) => {
                              const mat = e.target.value as PartMaterial;
                              applyDocMutation((d) => {
                                const t = d.nodes.find((n) => n.id === selectedNode.id);
                                if (t?.className === 'Part') t.material = mat;
                                return d;
                              });
                            }}
                            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                          >
                            {MATERIAL_OPTIONS.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">اللون</label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="color"
                              value={selectedNode.color}
                              onChange={(e) => {
                                const hex = e.target.value;
                                applyDocMutation((d) => {
                                  const t = d.nodes.find((n) => n.id === selectedNode.id);
                                  if (t?.className === 'Part') t.color = hex;
                                  return d;
                                });
                              }}
                              className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-900"
                            />
                            {COLOR_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                aria-label={`لون ${hex}`}
                                onClick={() => {
                                  applyDocMutation((d) => {
                                    const t = d.nodes.find((n) => n.id === selectedNode.id);
                                    if (t?.className === 'Part') t.color = hex;
                                    return d;
                                  });
                                }}
                                style={{ backgroundColor: hex }}
                                className="h-5 w-5 rounded border border-slate-600"
                              />
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className="flex items-center gap-2 text-slate-300">
                            <input
                              type="checkbox"
                              checked={selectedNode.anchored}
                              onChange={(e) => {
                                const val = e.target.checked;
                                applyDocMutation((d) => {
                                  const t = d.nodes.find((n) => n.id === selectedNode.id);
                                  if (t?.className === 'Part') t.anchored = val;
                                  return d;
                                });
                              }}
                            />
                            مثبّت (Anchored)
                          </label>
                          <label className="flex items-center gap-2 text-slate-300">
                            <input
                              type="checkbox"
                              checked={selectedNode.canCollide}
                              onChange={(e) => {
                                const val = e.target.checked;
                                applyDocMutation((d) => {
                                  const t = d.nodes.find((n) => n.id === selectedNode.id);
                                  if (t?.className === 'Part') t.canCollide = val;
                                  return d;
                                });
                              }}
                            />
                            تصادم (Collide)
                          </label>
                        </div>
                      </div>
                    )}

                    {selectedNode.className === 'Light' && (
                      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="font-bold text-slate-200">خصائص الضوء</div>
                        <label className="block">
                          <span className="text-[11px] text-slate-400">الشدة ({selectedNode.intensity})</span>
                          <input
                            type="range"
                            min={0}
                            max={6}
                            step={0.1}
                            value={selectedNode.intensity}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              applyDocMutation((d) => {
                                const t = d.nodes.find((n) => n.id === selectedNode.id);
                                if (t?.className === 'Light') t.intensity = val;
                                return d;
                              });
                            }}
                            className="w-full"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-slate-400">اللون</span>
                          <input
                            type="color"
                            value={selectedNode.color}
                            onChange={(e) => {
                              const val = e.target.value;
                              applyDocMutation((d) => {
                                const t = d.nodes.find((n) => n.id === selectedNode.id);
                                if (t?.className === 'Light') t.color = val;
                                return d;
                              });
                            }}
                            className="mt-1 block h-7 w-full cursor-pointer rounded border border-slate-700 bg-slate-900"
                          />
                        </label>
                      </div>
                    )}

                    {selectedNode.className === 'Script' && (
                      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="font-bold text-emerald-300">سكربت القواعد</div>
                        <button
                          type="button"
                          onClick={() => setViewMode('script')}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          فتح في محرر Monaco
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {inspectorTab === 'world' && doc && (
              <>
                <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="font-bold text-slate-200">أجواء السماء والإضاءة</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LIGHTING_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          applyDocMutation((d) => {
                            d.environment = { ...d.environment, ...preset.env };
                            return d;
                          }, `تم تطبيق نمط إضاءة "${preset.label}".`);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-semibold hover:border-amber-400"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="block">
                      <span className="text-[11px] text-slate-400">الجاذبية ({doc.environment.gravity})</span>
                      <input
                        type="range"
                        min={6}
                        max={45}
                        step={1}
                        value={doc.environment.gravity}
                        onChange={(e) => {
                          const g = Number(e.target.value);
                          applyDocMutation((d) => {
                            d.environment.gravity = g;
                            return d;
                          });
                        }}
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-400">التعرض ({doc.environment.exposure})</span>
                      <input
                        type="range"
                        min={0.5}
                        max={1.6}
                        step={0.05}
                        value={doc.environment.exposure}
                        onChange={(e) => {
                          const ex = Number(e.target.value);
                          applyDocMutation((d) => {
                            d.environment.exposure = ex;
                            return d;
                          });
                        }}
                        className="w-full"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="font-bold text-slate-200">أختام التضاريس الأساسية</div>
                  <p className="text-[11px] text-slate-400">
                    انقر لإسقاط كتل تضاريس جاهزة داخل مجلد Terrain مع دعم التراجع الكامل.
                  </p>
                  <div className="space-y-1.5">
                    {TERRAIN_BRUSHES.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        data-testid={`studio-terrain-${b.id}`}
                        onClick={() => handleStampTerrain(b.id, b.label)}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-right transition hover:border-amber-400/60 hover:bg-slate-800"
                      >
                        <div>
                          <div className="font-bold text-slate-100">{b.label}</div>
                          <div className="text-[10px] text-slate-400">{b.desc}</div>
                        </div>
                        <span
                          style={{ backgroundColor: b.hex }}
                          className="h-5 w-5 shrink-0 rounded-md border border-slate-600"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {inspectorTab === 'versions' && (
              <div className="space-y-2">
                {versions.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-slate-400">
                    لم يتم نشر أي إصدار بعد. اضغط «نشر الإصدار» لإصدار نسخة ثابتة (Immutable).
                  </div>
                ) : (
                  versions.map((v) => (
                    <div
                      key={v.versionNumber}
                      className="space-y-1 rounded-lg border border-slate-800 bg-slate-950 p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 font-mono font-bold text-amber-300">
                          <History className="h-3.5 w-3.5" />
                          {v.versionLabel}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(v.publishedAtMs).toLocaleTimeString('ar-SA')}
                        </span>
                      </div>
                      <p className="text-slate-300">{v.changelogAr}</p>
                      <div className="flex flex-wrap gap-2 font-mono text-[10px] text-slate-400">
                        <span>عقد: {v.nodeCount}</span>
                        <span>أجزاء: {v.partCount}</span>
                        <span>منقّى: {v.strippedPropertiesCount}</span>
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500" dir="ltr">
                        SHA-256: {v.sha256}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Output Console */}
      <footer className="flex h-24 shrink-0 flex-col border-t border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1 text-[11px] font-semibold text-slate-300">
          <span className="flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
            وحدة المخرجات والسجل (Output Console)
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            المالك: {creator.ownerName} ({creator.ownerId})
          </span>
        </div>
        <div
          data-testid="studio-output-console"
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-1 font-mono text-[11px]"
        >
          {consoleLogs.map((entry) => (
            <div
              key={entry.id}
              className={
                entry.level === 'error'
                  ? 'text-rose-400'
                  : entry.level === 'warn'
                    ? 'text-amber-300'
                    : entry.level === 'ok'
                      ? 'text-emerald-300'
                      : 'text-slate-300'
              }
            >
              <span className="ml-2 text-slate-500">[{entry.time}]</span>
              {entry.text}
            </div>
          ))}
        </div>
      </footer>

      {/* New Place Modal */}
      {showNewPlaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <form
            onSubmit={(e) => void handleCreateNewPlace(e)}
            className="w-full max-w-md space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <h2 className="text-base font-extrabold text-white">إنشاء مكان جديد في الاستوديو</h2>
            <label className="block text-xs">
              <span className="text-slate-300">اسم اللعبة بالعربية</span>
              <input
                type="text"
                required
                minLength={2}
                data-testid="new-place-title-ar"
                value={newTitleAr}
                onChange={(e) => setNewTitleAr(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-300">الاسم بالإنكليزية (للمعرّف)</span>
              <input
                type="text"
                required
                minLength={2}
                data-testid="new-place-title-en"
                value={newTitleEn}
                onChange={(e) => setNewTitleEn(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                dir="ltr"
              />
            </label>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="block">
                <span className="text-slate-300">التصنيف</span>
                <select
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value as GameGenre)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-white"
                >
                  <option value="hangout">تجمع اجتماعي</option>
                  <option value="obby">باركور وأوبي</option>
                  <option value="showcase">استكشاف</option>
                  <option value="arena">حلبة</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-300">اللاعبون</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newMaxPlayers}
                  onChange={(e) => setNewMaxPlayers(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="text-slate-300">الخصوصية</span>
                <select
                  value={newVisibility}
                  onChange={(e) => setNewVisibility(e.target.value as GameVisibility)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-white"
                >
                  <option value="public">عام</option>
                  <option value="friends">الأصدقاء</option>
                  <option value="private">خاص</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewPlaceModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="new-place-submit-btn"
                disabled={busyAction !== null}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                إنشاء وفتح
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Publish Modal */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <h2 className="text-base font-extrabold text-white">نشر إصدار ثابت إلى مركز الألعاب</h2>

            {lastPublishedSuccess ? (
              <div className="space-y-3" data-testid="publish-success-box">
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="space-y-1">
                    <div className="font-bold">
                      تم النشر بنجاح ({lastPublishedSuccess.versionLabel})
                    </div>
                    <div>
                      معرّف اللعبة في المركز:{' '}
                      <span className="font-mono text-white">{lastPublishedSuccess.gameId}</span>
                    </div>
                    <div className="truncate font-mono text-[10px] text-emerald-300/80" dir="ltr">
                      SHA-256: {lastPublishedSuccess.sha256.slice(0, 24)}...
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPublishModal(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    data-testid="publish-play-now"
                    onClick={() => {
                      setShowPublishModal(false);
                      onPlayPublishedGame(lastPublishedSuccess.gameId);
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    العب من المركز الآن
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handlePublishConfirm(e)} className="space-y-3">
                <p className="text-xs text-slate-300">
                  سيتم التحقق من سلامة المخطط، تجريد أي خصائص غير مصرح بها، وحفظ لقطة غير قابلة للتعديل
                  مع إتاحتها فوراً في مركز الألعاب.
                </p>
                <label className="block text-xs">
                  <span className="text-slate-300">ملاحظات الإصدار</span>
                  <input
                    type="text"
                    value={publishChangelog}
                    onChange={(e) => setPublishChangelog(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-300">مستوى الظهور في المركز</span>
                  <select
                    value={publishVisibility}
                    onChange={(e) => setPublishVisibility(e.target.value as GameVisibility)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"
                  >
                    <option value="public">عام للجميع</option>
                    <option value="friends">الأصدقاء فقط</option>
                    <option value="private">خاص</option>
                  </select>
                </label>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPublishModal(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    data-testid="publish-confirm-btn"
                    disabled={busyAction !== null}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    تأكيد النشر الآن
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
