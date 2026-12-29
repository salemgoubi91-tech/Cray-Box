import React, { Component, ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'حدث خطأ غير متوقع.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error && parsed.path) {
        readable = `خطأ في صلاحيات البيانات (${parsed.path}): ${parsed.error}`;
      }
    } catch {
      // Non-JSON error message
    }
    return { hasError: true, message: readable };
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102033] p-6 text-[#f4f7fb]">
          <div className="w-full max-w-md rounded-xl border border-[#ef5b4a]/40 bg-[#15283f] p-6 text-center shadow-2xl">
            <h1 className="font-display text-xl font-bold text-[#fecaca]">
              حدث خطأ أثناء تشغيل التطبيق
            </h1>
            <p className="mt-2 break-words text-xs text-[#cbd5e1]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-bold text-[#102033] hover:bg-[#fbbf24]"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
