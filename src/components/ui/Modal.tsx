import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidthClass = 'max-w-[480px]',
}: ModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cb-modal-title"
        onClick={(event) => event.stopPropagation()}
        style={{ boxShadow: 'var(--cb-shadow-popover)' }}
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-primary)] overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--cb-border)] px-5 py-4 shrink-0">
          <h3 id="cb-modal-title" className="cb-heading-md text-start">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('controls.close')}
            className="cb-focus-ring inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer transition-colors"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4 cb-body-md text-[var(--cb-text-secondary)] text-start overflow-y-auto">
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 px-5 py-3.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
