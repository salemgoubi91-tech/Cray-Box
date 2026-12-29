import React from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

declare global {
  interface Window {
    MonacoEnvironment?: {
      getWorker: (_moduleId: string, label: string) => Worker;
    };
  }
}

let monacoConfigured = false;
function ensureMonacoConfigured(): void {
  if (monacoConfigured || typeof window === 'undefined') return;
  monacoConfigured = true;
  if (!window.MonacoEnvironment) {
    const workerBlob = new Blob(['self.onmessage = function() {};'], {
      type: 'text/javascript',
    });
    const workerUrl = URL.createObjectURL(workerBlob);
    window.MonacoEnvironment = {
      getWorker: () => new Worker(workerUrl),
    };
  }
  loader.config({ monaco });
}

interface ScriptCodeEditorProps {
  scriptId: string;
  scriptName: string;
  scriptType: 'server' | 'client' | 'module';
  value: string;
  onChange: (nextSource: string) => void;
}

export const ScriptCodeEditor: React.FC<ScriptCodeEditorProps> = ({
  scriptId,
  scriptName,
  scriptType,
  value,
  onChange,
}) => {
  ensureMonacoConfigured();

  return (
    <div className="flex h-full w-full flex-col bg-slate-950" data-testid="studio-monaco-wrapper">
      <div
        dir="rtl"
        className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2 text-xs text-slate-300"
      >
        <div className="flex items-center gap-2 font-mono">
          <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
            {scriptType.toUpperCase()}
          </span>
          <span className="font-semibold text-white">{scriptName}.ts</span>
        </div>
        <span className="text-[11px] text-slate-400">
          محرر Monaco · جاهز للتنفيذ في بيئة QuickJS الآمنة (المرحلة 8)
        </span>
      </div>
      <div className="relative min-h-0 flex-1" dir="ltr">
        <Editor
          key={scriptId}
          height="100%"
          defaultLanguage="javascript"
          theme="vs-dark"
          value={value}
          onChange={(v) => onChange(v ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: 'on',
            tabSize: 2,
            automaticLayout: true,
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            padding: { top: 12, bottom: 12 },
          }}
        />
      </div>
    </div>
  );
};
