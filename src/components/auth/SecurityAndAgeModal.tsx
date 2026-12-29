import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Copy,
  Download,
  IdCard,
  KeyRound,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import {
  AgeBracket,
  isUnder13Bracket,
  TwoStepMethod,
  useOnboardingStore,
} from '../../state/onboardingStore';
import { Badge, Button, Input, Modal } from '../ui';
import { QrCodeSvg } from './QrCodeSvg';

interface SecurityAndAgeModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'twoStep' | 'age';
}

const AGE_BRACKETS: AgeBracket[] = ['5-8', '9-12', '13-17', '18+'];

export function SecurityAndAgeModal({
  open,
  onClose,
  initialTab = 'twoStep',
}: SecurityAndAgeModalProps) {
  const { t } = useI18n();
  const account = useOnboardingStore((s) => s.account);
  const enableTwoStep = useOnboardingStore((s) => s.enableTwoStep);
  const disableTwoStep = useOnboardingStore((s) => s.disableTwoStep);
  const acknowledgeRecoveryCodes = useOnboardingStore((s) => s.acknowledgeRecoveryCodes);
  const setAgeBracket = useOnboardingStore((s) => s.setAgeBracket);

  const [tab, setTab] = useState<'twoStep' | 'age'>(initialTab);
  const [selected2svMethod, setSelected2svMethod] = useState<TwoStepMethod>(
    account?.twoStepMethod ?? 'authenticator',
  );
  const [emailInput, setEmailInput] = useState(account?.verifiedEmail || 'security@example.com');
  const [authCodeInput, setAuthCodeInput] = useState('');
  const [securityKeyConfirmed, setSecurityKeyConfirmed] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [ageStatusMsg, setAgeStatusMsg] = useState<string | null>(null);

  const currentBracket: AgeBracket = account?.ageBracket ?? '13-17';
  const under13 = isUnder13Bracket(currentBracket);
  const twoStepEnabled = account?.twoStepEnabled ?? false;
  const recoveryCodes = account?.recoveryCodes ?? [];
  const recoveryAcknowledged = account?.recoveryCodesAcknowledged ?? false;

  const handleEnable2sv = () => {
    if (selected2svMethod === 'authenticator' && authCodeInput.trim().length < 6) {
      return;
    }
    if (selected2svMethod === 'securityKey' && !securityKeyConfirmed) {
      return;
    }
    enableTwoStep(selected2svMethod, under13 ? '' : emailInput);
  };

  const handleCopyCodes = async () => {
    if (recoveryCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopiedRecovery(true);
      window.setTimeout(() => setCopiedRecovery(false), 1600);
    } catch {
      setCopiedRecovery(true);
    }
  };

  const handleDownloadCodes = () => {
    if (recoveryCodes.length === 0) return;
    const blob = new Blob(
      [`CRAY BOX 2SV Recovery Codes\n\n${recoveryCodes.join('\n')}\n`],
      { type: 'text/plain;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'craybox-recovery-codes.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('safety.modalTitle')}
      maxWidthClass="max-w-[560px]"
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t('controls.close')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Tabs: 2SV | Age & Safety */}
        <div
          className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] p-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'twoStep'}
            onClick={() => setTab('twoStep')}
            className={`cb-focus-ring inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] px-3 cb-body-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'twoStep'
                ? 'bg-[var(--cb-surface)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] border border-transparent'
            }`}
          >
            <ShieldCheck size={15} aria-hidden="true" />
            <span>{t('safety.tabTwoStep')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'age'}
            onClick={() => setTab('age')}
            className={`cb-focus-ring inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] px-3 cb-body-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'age'
                ? 'bg-[var(--cb-surface)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] border border-transparent'
            }`}
          >
            <IdCard size={15} aria-hidden="true" />
            <span>{t('safety.tabAge')}</span>
          </button>
        </div>

        {/* Tab 1: 2SV */}
        {tab === 'twoStep' && (
          <div className="flex flex-col gap-4 text-start">
            <p className="cb-body-sm text-[var(--cb-text-secondary)]">
              {t('safety.twoStepIntro')}
            </p>

            {/* 3 2SV Methods */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: 'email' as TwoStepMethod,
                  label: t('safety.methodEmail'),
                  icon: <Mail size={15} aria-hidden="true" />,
                  disabled: under13,
                },
                {
                  id: 'authenticator' as TwoStepMethod,
                  label: t('safety.methodAuthApp'),
                  icon: <Smartphone size={15} aria-hidden="true" />,
                  disabled: false,
                },
                {
                  id: 'securityKey' as TwoStepMethod,
                  label: t('safety.methodSecurityKey'),
                  icon: <KeyRound size={15} aria-hidden="true" />,
                  disabled: false,
                },
              ].map((m) => {
                const selected = selected2svMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={m.disabled}
                    onClick={() => setSelected2svMethod(m.id)}
                    className={`cb-focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border px-3 cb-label-md font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                        : 'border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)]'
                    } ${m.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {selected2svMethod === 'email' && (
              <Input
                type="email"
                label={t('safety.verifiedEmailLabel')}
                placeholder={t('safety.verifiedEmailPlaceholder')}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                disabled={under13}
                helperText={under13 ? t('safety.sensitiveContactDeleted') : undefined}
              />
            )}

            {selected2svMethod === 'authenticator' && !twoStepEnabled && (
              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 p-3.5">
                <QrCodeSvg
                  value="otpauth://totp/CRAYBOX:player?secret=CBX7Q9M2K4L8P5&issuer=CRAYBOX"
                  size={112}
                  label={t('safety.methodAuthApp')}
                />
                <div className="flex flex-1 flex-col gap-2.5 w-full">
                  <p className="cb-body-sm text-[var(--cb-text-secondary)]">
                    {t('safety.authAppSetupDesc')}
                  </p>
                  <div className="rounded-[6px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-1.5 cb-caption font-mono text-[var(--cb-text-primary)] tabular-nums">
                    {t('safety.authAppSecretLabel')}: <span dir="ltr">CBX7-Q9M2-K4L8-P5</span>
                  </div>
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    placeholder={t('safety.authAppCodePlaceholder')}
                    value={authCodeInput}
                    onChange={(e) => setAuthCodeInput(e.target.value)}
                  />
                </div>
              </div>
            )}

            {selected2svMethod === 'securityKey' && !twoStepEnabled && (
              <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 p-3.5">
                <p className="cb-body-sm text-[var(--cb-text-secondary)]">
                  {t('safety.securityKeyDesc')}
                </p>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setSecurityKeyConfirmed(true)}
                    startIcon={<KeyRound size={15} aria-hidden="true" />}
                  >
                    {t('safety.securityKeyAction')}
                  </Button>
                  {securityKeyConfirmed && (
                    <Badge variant="success" icon={<CheckCircle2 size={13} aria-hidden="true" />}>
                      {t('auth.passkeyVerified')}
                    </Badge>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              {twoStepEnabled ? (
                <>
                  <Badge variant="success" icon={<ShieldCheck size={13} aria-hidden="true" />}>
                    {t('landing.twoFactorStatusOn')}
                  </Badge>
                  <Button variant="outline" onClick={disableTwoStep}>
                    {t('safety.disableTwoStep')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  fullWidth
                  onClick={handleEnable2sv}
                  disabled={
                    (selected2svMethod === 'authenticator' && authCodeInput.trim().length < 6) ||
                    (selected2svMethod === 'securityKey' && !securityKeyConfirmed) ||
                    (selected2svMethod === 'email' && under13)
                  }
                  disabledReason={
                    selected2svMethod === 'authenticator'
                      ? t('safety.authAppCodePlaceholder')
                      : selected2svMethod === 'securityKey'
                        ? t('safety.securityKeyDesc')
                        : undefined
                  }
                >
                  {t('safety.enableTwoStep')}
                </Button>
              )}
            </div>

            {/* One-time recovery codes */}
            {twoStepEnabled && recoveryCodes.length > 0 && !recoveryAcknowledged && (
              <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--cb-warning)]/40 bg-[var(--cb-warning-soft)] p-4">
                <div>
                  <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                    {t('safety.recoveryTitle')}
                  </h4>
                  <p className="cb-body-sm mt-0.5 text-[var(--cb-text-secondary)]">
                    {t('safety.recoveryDesc')}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="grid grid-cols-2 gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-3 font-mono cb-body-sm text-[var(--cb-text-primary)] tabular-nums"
                >
                  {recoveryCodes.map((code) => (
                    <div key={code}>{code}</div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={handleCopyCodes}
                      startIcon={<Copy size={14} aria-hidden="true" />}
                    >
                      {copiedRecovery ? t('auth.quickCodeCopied') : t('safety.recoveryCopyAll')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleDownloadCodes}
                      startIcon={<Download size={14} aria-hidden="true" />}
                    >
                      {t('safety.recoveryDownload')}
                    </Button>
                  </div>
                  <Button variant="primary" onClick={acknowledgeRecoveryCodes}>
                    {t('safety.recoveryConfirmSaved')}
                  </Button>
                </div>
              </div>
            )}

            {twoStepEnabled && recoveryAcknowledged && (
              <div className="rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2.5 cb-body-sm text-[var(--cb-text-secondary)]">
                {t('safety.recoveryHiddenNote')}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Age Estimation & Contact Scrubbing */}
        {tab === 'age' && (
          <div className="flex flex-col gap-4 text-start">
            <div className="flex flex-col gap-2">
              <span className="cb-body-sm font-medium text-[var(--cb-text-primary)]">
                {t('safety.ageSectionTitle')}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AGE_BRACKETS.map((bracket) => {
                  const active = currentBracket === bracket;
                  return (
                    <button
                      key={bracket}
                      type="button"
                      onClick={() => {
                        setAgeBracket(bracket);
                        setAgeStatusMsg(null);
                      }}
                      className={`cb-focus-ring min-h-[44px] rounded-[8px] border px-2 cb-label-md font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                          : 'border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)]'
                      }`}
                    >
                      {t(`safety.ageBrackets.${bracket}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 p-3.5">
              <p className="cb-body-sm text-[var(--cb-text-primary)]">
                {t(`safety.ageRules.${currentBracket}`)}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {under13 ? (
                  <Badge variant="warning" icon={<ShieldAlert size={13} aria-hidden="true" />}>
                    {t('safety.sensitiveContactDeleted')}
                  </Badge>
                ) : (
                  <Badge variant="success" icon={<ShieldCheck size={13} aria-hidden="true" />}>
                    {t('safety.sensitiveContactProtected')}
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--cb-border)] pt-4">
              <span className="cb-body-sm font-medium text-[var(--cb-text-primary)]">
                {t('safety.verifyMethodTitle')}
              </span>
              <p className="cb-caption text-[var(--cb-text-muted)]">
                {t('safety.verifyCameraNote')}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setAgeBracket(currentBracket, 'camera');
                    setAgeStatusMsg(t('safety.verifyCameraSuccess'));
                  }}
                  startIcon={<Camera size={16} aria-hidden="true" />}
                >
                  {t('safety.verifyCameraBtn')}
                </Button>

                <Button
                  variant="outline"
                  disabled={under13}
                  disabledReason={t('safety.verifyIdDisabledReason')}
                  onClick={() => {
                    setAgeBracket(currentBracket, 'id');
                    setAgeStatusMsg(t('safety.verifyIdSuccess'));
                  }}
                  startIcon={<IdCard size={16} aria-hidden="true" />}
                >
                  {t('safety.verifyIdBtn')}
                </Button>
              </div>

              {under13 && (
                <p className="cb-caption text-[var(--cb-text-muted)]">
                  {t('safety.verifyIdDisabledReason')}
                </p>
              )}

              {ageStatusMsg && (
                <div className="rounded-[8px] border border-[var(--cb-success)]/30 bg-[var(--cb-success-soft)] px-3.5 py-2.5 cb-body-sm text-[var(--cb-success)]">
                  {ageStatusMsg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
