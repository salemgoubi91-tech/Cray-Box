import React, { useEffect, useState } from 'react';
import { Check, Copy, RotateCcw, X } from 'lucide-react';
import { useClientStore } from '../store';

interface SceneJsonModalProps {
  isOpen: boolean;
  onClose: () => void;
  getPlaceJson: () => string;
  loadPlaceJson: (raw: string) => { ok: true; nodeCount: number } | { ok: false; error: string };
}

export function SceneJsonModal({
  isOpen,
  onClose,
  getPlaceJson,
  loadPlaceJson,
}: SceneJsonModalProps) {
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const sceneNotice = useClientStore((s) => s.sceneNotice);
  const setSceneNotice = useClientStore((s) => s.setSceneNotice);

  useEffect(() => {
    if (isOpen) {
      setDraft(getPlaceJson());
      setSceneNotice(null);
      setCopied(false);
    }
  }, [isOpen, getPlaceJson, setSceneNotice]);

  if (!isOpen) return null;

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setSceneNotice({ kind: 'ok', text: 'تم نسخ بيانات المشهد JSON.' });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSceneNotice({ kind: 'error', text: 'تعذر النسخ التلقائي. يمكنك تحديد النص ونسخه يدوياً.' });
    }
  };

  const handleApply = (): void => {
    const res = loadPlaceJson(draft);
    if (res.ok) {
      setDraft(getPlaceJson());
      setSceneNotice({
        kind: 'ok',
        text: `تم تحميل المشهد وإعادة بنائه بنجاح (${res.nodeCount} عقدة).`,
      });
    } else {
      setSceneNotice({ kind: 'error', text: res.error });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بيانات المشهد place.json"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#09131f]/75 p-4"
    >
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#102033] text-[#f4f7fb] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold">بيانات المشهد (place.json)</h2>
            <p className="text-xs text-[#9cb2c9]">
              تحقق من التسلسل وإعادة التحميل المباشر لمخطط DataModel
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة بيانات المشهد"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#cbd5e1] transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-hidden p-4">
          <textarea
            dir="ltr"
            spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="محرر JSON للمشهد"
            className="min-h-[260px] flex-1 resize-none rounded-lg border border-white/15 bg-[#0a1522] p-3 font-mono text-xs leading-relaxed text-[#e2ecf7] focus:border-[#f59e0b] focus:outline-none"
          />

          {sceneNotice && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                sceneNotice.kind === 'ok'
                  ? 'border-[#26a69a]/50 bg-[#26a69a]/15 text-[#99f6e4]'
                  : 'border-[#ef5b4a]/50 bg-[#ef5b4a]/15 text-[#fecaca]'
              }`}
            >
              {sceneNotice.text}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#e2ecf7] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-4 w-4 text-[#26a69a]" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'تم النسخ' : 'نسخ JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(getPlaceJson());
                setSceneNotice(null);
              }}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#e2ecf7] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>استعادة الحالي</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-lg bg-[#f59e0b] px-4 py-2 text-xs font-bold text-[#102033] transition-colors hover:bg-[#fbbf24] whitespace-nowrap shrink-0"
          >
            إعادة تحميل المشهد من JSON
          </button>
        </div>
      </div>
    </div>
  );
}
