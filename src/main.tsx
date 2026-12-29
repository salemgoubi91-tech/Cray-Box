import { Component, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

interface RootBoundaryState {
  hasError: boolean;
  message: string;
}

class RootBootBoundary extends Component<{ children: ReactNode }, RootBoundaryState> {
  public state: RootBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): RootBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع أثناء تشغيل التطبيق.',
    };
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: '#F6F7FA',
            color: '#13141A',
            fontFamily: '"IBM Plex Sans Arabic", system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              width: '100%',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E3E6ED',
              borderRadius: '12px',
              padding: '24px',
              textAlign: 'center',
            }}
          >
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>
              تعذر تحميل الواجهة
            </h1>
            <p
              style={{
                marginTop: '10px',
                fontSize: '13px',
                color: '#4A5060',
                wordBreak: 'break-word',
              }}
            >
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: '18px',
                minHeight: '44px',
                padding: '0 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#FF3B5C',
                color: '#FFFFFF',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
              }}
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

function showFatalOverlay(message: string): void {
  const root = document.getElementById('root');
  if (!root || root.dataset.mounted === '1') return;
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.setAttribute('dir', 'rtl');
  wrap.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F6F7FA;color:#13141A;font-family:"IBM Plex Sans Arabic",system-ui,sans-serif;';
  const card = document.createElement('div');
  card.style.cssText =
    'max-width:420px;width:100%;background:#FFFFFF;border:1px solid #E3E6ED;border-radius:12px;padding:24px;text-align:center;';
  const title = document.createElement('h1');
  title.style.cssText = 'margin:0;font-size:18px;font-weight:700;';
  title.textContent = 'تعذر بدء تشغيل CRAY BOX';
  const msg = document.createElement('p');
  msg.style.cssText = 'margin-top:10px;font-size:13px;color:#4A5060;word-break:break-word;';
  msg.textContent = message;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'إعادة تحميل الصفحة';
  btn.style.cssText =
    'margin-top:18px;min-height:44px;padding:0 20px;border-radius:8px;border:none;background:#FF3B5C;color:#FFFFFF;font-weight:600;font-size:14px;cursor:pointer;';
  btn.addEventListener('click', () => window.location.reload());
  card.append(title, msg, btn);
  wrap.appendChild(card);
  root.appendChild(wrap);
}

window.addEventListener('error', (event) => {
  if (!event.error && !event.filename) return;
  const msg = event.message || '';
  if (/websocket|resizeobserver|script error/i.test(msg)) return;
  showFatalOverlay(msg || 'Runtime error during startup.');
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const text = reason instanceof Error ? reason.message : String(reason ?? '');
  if (!text || /websocket|abort|network|offline|resizeobserver/i.test(text)) return;
  showFatalOverlay(text);
});

async function bootstrap(): Promise<void> {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  try {
    const { default: App } = await import('./App.tsx');
    rootEl.dataset.mounted = '1';
    createRoot(rootEl).render(
      <RootBootBoundary>
        <App />
      </RootBootBoundary>,
    );
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    showFatalOverlay(text);
  }
}

void bootstrap();
