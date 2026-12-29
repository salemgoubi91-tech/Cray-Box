import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Mail,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { signInWithGooglePopup } from '../../hub/socialService';
import { useI18n } from '../../i18n/I18nProvider';
import {
  generateQuickCode,
  generateSixDigitOtp,
  useOnboardingStore,
} from '../../state/onboardingStore';
import { Badge, Button, Input, Modal } from '../ui';
import { QrCodeSvg } from './QrCodeSvg';

type LoginMethod = 'password' | 'passkey' | 'quick' | 'otp';

interface LogInModalProps {
  open: boolean;
  onClose: () => void;
  onSwitchToSignUp: () => void;
  onComplete?: () => void;
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LogInModal({
  open,
  onClose,
  onSwitchToSignUp,
  onComplete,
}: LogInModalProps) {
  const { t } = useI18n();
  const logIn = useOnboardingStore((s) => s.logIn);

  const [method, setMethod] = useState<LoginMethod>('password');

  // Password method
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | undefined>();

  // Passkey method
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);

  // Quick Code method (6-char code + QR valid for 5 minutes)
  const [quickCode, setQuickCode] = useState(() => generateQuickCode());
  const [quickSecondsLeft, setQuickSecondsLeft] = useState(300);
  const [copiedQuick, setCopiedQuick] = useState(false);

  // Email OTP method
  const [otpEmail, setOtpEmail] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpError, setOtpError] = useState<string | undefined>();

  // Google optional sign-in status
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || method !== 'quick') return;
    const timer = window.setInterval(() => {
      setQuickSecondsLeft((prev) => {
        if (prev <= 1) {
          setQuickCode(generateQuickCode());
          return 300;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, method]);

  useEffect(() => {
    if (!open || otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, otpCooldown]);

  const finishLogin = (
    handle: string,
    loginMethod: 'password' | 'passkey' | 'quickCode' | 'otp' | 'google',
  ) => {
    logIn({ identifier: handle, method: loginMethod });
    onClose();
    onComplete?.();
  };

  const handlePasswordSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (identifier.trim().length < 3 || password.length < 8) {
      setPasswordError(t('auth.invalidCredentials'));
      return;
    }
    setPasswordError(undefined);
    finishLogin(identifier, 'password');
  };

  const handlePasskeyAuth = () => {
    setPasskeyBusy(true);
    setPasskeyMessage(null);
    window.setTimeout(() => {
      setPasskeyBusy(false);
      setPasskeyMessage(t('auth.passkeyVerified'));
      finishLogin(identifier.trim() || 'guest', 'passkey');
    }, 350);
  };

  const handleCopyQuickCode = async () => {
    try {
      await navigator.clipboard.writeText(quickCode);
      setCopiedQuick(true);
      window.setTimeout(() => setCopiedQuick(false), 1600);
    } catch {
      setCopiedQuick(true);
    }
  };

  const handleRefreshQuickCode = () => {
    setQuickCode(generateQuickCode());
    setQuickSecondsLeft(300);
  };

  const handleSendOtp = (event: React.FormEvent) => {
    event.preventDefault();
    if (!otpEmail.includes('@')) {
      setOtpError(t('auth.otpEmailPlaceholder'));
      return;
    }
    setOtpError(undefined);
    setGeneratedOtp(generateSixDigitOtp());
    setOtpInput('');
    setOtpCooldown(30);
  };

  const handleVerifyOtp = (event: React.FormEvent) => {
    event.preventDefault();
    if (!generatedOtp || otpInput.trim() !== generatedOtp) {
      setOtpError(t('auth.otpInvalid'));
      return;
    }
    setOtpError(undefined);
    finishLogin(otpEmail, 'otp');
  };

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setGoogleError(null);
    try {
      const user = await signInWithGooglePopup();
      finishLogin(user.email || user.displayName || 'player', 'google');
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message.slice(0, 90) : 'Sign-in cancelled');
    } finally {
      setGoogleBusy(false);
    }
  };

  const tabs: { id: LoginMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'password', label: t('auth.methodPassword'), icon: <KeyRound size={14} aria-hidden="true" /> },
    { id: 'passkey', label: t('auth.methodPasskey'), icon: <Fingerprint size={14} aria-hidden="true" /> },
    { id: 'quick', label: t('auth.methodQuick'), icon: <QrCode size={14} aria-hidden="true" /> },
    { id: 'otp', label: t('auth.methodOtp'), icon: <Mail size={14} aria-hidden="true" /> },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('auth.logInTitle')}
      maxWidthClass="max-w-[520px]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSwitchToSignUp}
            className="cb-focus-ring cb-body-sm font-medium text-[var(--cb-link)] hover:underline cursor-pointer"
          >
            {t('auth.switchToSignUp')}
          </button>
          <Button variant="ghost" onClick={onClose}>
            {t('controls.close')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* 4-method segmented switcher */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] p-1"
          role="tablist"
        >
          {tabs.map((item) => {
            const active = method === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMethod(item.id)}
                className={`cb-focus-ring inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[6px] px-2 cb-label-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--cb-surface)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                    : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] border border-transparent'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Method 1: Password */}
        {method === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
            <Input
              label={t('auth.identifierLabel')}
              placeholder={t('auth.identifierPlaceholder')}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
            />

            <Input
              type={showPassword ? 'text' : 'password'}
              label={t('auth.passwordLabel')}
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              errorText={passwordError}
              endAction={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? t('auth.hidePassword') : t('auth.showPassword')
                  }
                  className="cb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--cb-text-muted)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Button type="submit" variant="primary" fullWidth debounceMs={500}>
              {t('auth.submitLogIn')}
            </Button>
          </form>
        )}

        {/* Method 2: Passkey */}
        {method === 'passkey' && (
          <div className="flex flex-col gap-4 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 p-4 text-start">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-accent-cyan)] shrink-0">
                <Fingerprint size={20} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                  {t('auth.passkeyTitle')}
                </h4>
                <p className="cb-body-sm text-[var(--cb-text-secondary)]">
                  {t('auth.passkeyDesc')}
                </p>
              </div>
            </div>

            {passkeyMessage && (
              <Badge variant="success" icon={<CheckCircle2 size={13} aria-hidden="true" />}>
                {passkeyMessage}
              </Badge>
            )}

            <Button
              variant="primary"
              fullWidth
              loading={passkeyBusy}
              onClick={handlePasskeyAuth}
              startIcon={<Fingerprint size={17} aria-hidden="true" />}
            >
              {t('auth.passkeyVerifyBtn')}
            </Button>
          </div>
        )}

        {/* Method 3: Quick Log In (6-char code + QR valid 5m) */}
        {method === 'quick' && (
          <div className="flex flex-col gap-4 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 p-4 text-start">
            <div>
              <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                {t('auth.quickCodeTitle')}
              </h4>
              <p className="cb-body-sm mt-1 text-[var(--cb-text-secondary)]">
                {t('auth.quickCodeDesc')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <QrCodeSvg
                value={`craybox://quick-login?code=${quickCode}`}
                size={128}
                label={t('auth.quickCodeTitle')}
              />

              <div className="flex flex-1 flex-col gap-3 w-full">
                <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-4 py-3">
                  <span
                    dir="ltr"
                    className="font-mono text-[22px] font-bold tracking-[0.18em] text-[var(--cb-text-primary)] tabular-nums"
                  >
                    {quickCode}
                  </span>
                  <span className="cb-label-md text-[var(--cb-text-muted)] tabular-nums whitespace-nowrap">
                    {t('auth.quickCodeExpires')}{' '}
                    <strong className="text-[var(--cb-text-primary)]">
                      {formatCountdown(quickSecondsLeft)}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={handleCopyQuickCode}
                    startIcon={<Copy size={15} aria-hidden="true" />}
                  >
                    {copiedQuick ? t('auth.quickCodeCopied') : t('auth.quickCodeCopy')}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={handleRefreshQuickCode}
                    startIcon={<RefreshCw size={15} aria-hidden="true" />}
                  >
                    {t('auth.quickCodeRefresh')}
                  </Button>
                </div>

                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => finishLogin(identifier.trim() || 'guest', 'quickCode')}
                >
                  {t('auth.quickCodeApprove')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Method 4: Email OTP */}
        {method === 'otp' && (
          <div className="flex flex-col gap-4">
            <form onSubmit={handleSendOtp} className="flex flex-col gap-3">
              <Input
                type="email"
                label={t('auth.otpEmailLabel')}
                placeholder={t('auth.otpEmailPlaceholder')}
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                errorText={!generatedOtp ? otpError : undefined}
              />
              <Button
                type="submit"
                variant={generatedOtp ? 'outline' : 'primary'}
                disabled={otpCooldown > 0}
                disabledReason={
                  otpCooldown > 0 ? `${t('auth.otpResendIn')} ${otpCooldown}s` : undefined
                }
              >
                {otpCooldown > 0
                  ? `${t('auth.otpResendIn')} ${otpCooldown}s`
                  : t('auth.otpSendBtn')}
              </Button>
            </form>

            {generatedOtp && (
              <form
                onSubmit={handleVerifyOtp}
                className="flex flex-col gap-3 border-t border-[var(--cb-border)] pt-4"
              >
                <div className="rounded-[8px] border border-[var(--cb-info)]/30 bg-[var(--cb-info-soft)] px-3.5 py-2.5 cb-body-sm text-[var(--cb-text-primary)] text-start">
                  {t('auth.otpSentHint')}{' '}
                  <span dir="ltr" className="font-mono font-bold tabular-nums">
                    {generatedOtp}
                  </span>
                </div>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  label={t('auth.otpCodeLabel')}
                  placeholder={t('auth.otpCodePlaceholder')}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  errorText={otpError}
                />
                <Button type="submit" variant="primary" fullWidth>
                  {t('auth.otpVerifyBtn')}
                </Button>
              </form>
            )}
          </div>
        )}

        {/* Secondary Firebase Google Option */}
        <div className="border-t border-[var(--cb-border)] pt-3 flex flex-col gap-2">
          <Button
            variant="outline"
            fullWidth
            loading={googleBusy}
            onClick={handleGoogleSignIn}
          >
            {t('auth.googleSignIn')}
          </Button>
          {googleError && (
            <p className="cb-caption text-[var(--cb-error)] text-start">{googleError}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
