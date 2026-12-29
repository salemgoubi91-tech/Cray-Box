import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import {
  ageToBracket,
  computeAgeFromBirthDate,
  evaluatePasswordStrength,
  GenderOption,
  isUnder13Bracket,
  isValidHandle,
  normalizeHandleInput,
  useOnboardingStore,
} from '../../state/onboardingStore';
import { Badge, Button, Input, Modal } from '../ui';

interface SignUpModalProps {
  open: boolean;
  onClose: () => void;
  onSwitchToLogIn: () => void;
  onComplete?: () => void;
}

export function SignUpModal({
  open,
  onClose,
  onSwitchToLogIn,
  onComplete,
}: SignUpModalProps) {
  const { t } = useI18n();
  const signUp = useOnboardingStore((s) => s.signUp);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [birthDate, setBirthDate] = useState('2011-06-15');
  const [gender, setGender] = useState<GenderOption>('unspecified');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [parentConsent, setParentConsent] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);

  const normalizedHandle = useMemo(() => normalizeHandleInput(username), [username]);
  const handleValid = isValidHandle(normalizedHandle);
  const ageYears = useMemo(() => computeAgeFromBirthDate(birthDate), [birthDate]);
  const validAge = ageYears !== null && ageYears >= 5;
  const ageBracket = ageYears !== null ? ageToBracket(ageYears) : null;
  const needsParentConsent = ageYears !== null && ageYears < 18;
  const under13 = ageBracket !== null && isUnder13Bracket(ageBracket);
  const passwordStrength = evaluatePasswordStrength(password);

  const canSubmit =
    handleValid &&
    password.length >= 8 &&
    validAge &&
    termsAccepted &&
    (!needsParentConsent || parentConsent);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittedAttempt(true);
    if (!canSubmit || !validAge) return;

    signUp({
      username: normalizedHandle,
      birthDate,
      gender,
      parentalConsent: parentConsent,
    });
    setSubmittedAttempt(false);
    onClose();
    onComplete?.();
  };

  const strengthVariant =
    passwordStrength === 'strong'
      ? 'success'
      : passwordStrength === 'medium'
        ? 'warning'
        : 'error';

  const strengthLabel =
    passwordStrength === 'strong'
      ? t('auth.passwordStrong')
      : passwordStrength === 'medium'
        ? t('auth.passwordMedium')
        : t('auth.passwordWeak');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('auth.signUpTitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSwitchToLogIn}
            className="cb-focus-ring cb-body-sm font-medium text-[var(--cb-link)] hover:underline cursor-pointer"
          >
            {t('auth.switchToLogIn')}
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t('controls.cancel')}
            </Button>
            <Button
              type="submit"
              form="cb-signup-form"
              variant="primary"
              debounceMs={500}
            >
              {t('auth.submitSignUp')}
            </Button>
          </div>
        </div>
      }
    >
      <form id="cb-signup-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label={t('auth.usernameLabel')}
          placeholder={t('auth.usernamePlaceholder')}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          errorText={
            submittedAttempt && !handleValid ? t('auth.usernameRule') : undefined
          }
          helperText={!submittedAttempt || handleValid ? t('auth.usernameRule') : undefined}
        />

        <div className="flex flex-col gap-1.5">
          <Input
            type={showPassword ? 'text' : 'password'}
            label={t('auth.passwordLabel')}
            placeholder={t('auth.passwordPlaceholder')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            errorText={
              submittedAttempt && password.length < 8
                ? t('auth.passwordPlaceholder')
                : undefined
            }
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
          {password.length > 0 && (
            <div className="flex items-center justify-start">
              <Badge variant={strengthVariant}>{strengthLabel}</Badge>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            type="date"
            label={t('auth.birthDateLabel')}
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            errorText={
              submittedAttempt && !validAge ? t('auth.invalidBirthDate') : undefined
            }
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cb-signup-gender"
              className="cb-body-sm font-medium text-[var(--cb-text-primary)] text-start"
            >
              {t('auth.genderLabel')}
            </label>
            <select
              id="cb-signup-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as GenderOption)}
              className="cb-body-md w-full min-h-[44px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)] focus:ring-2 focus:ring-[var(--cb-focus-ring)]/25"
            >
              <option value="unspecified">{t('auth.genderUnspecified')}</option>
              <option value="male">{t('auth.genderMale')}</option>
              <option value="female">{t('auth.genderFemale')}</option>
            </select>
          </div>
        </div>

        {ageBracket && (
          <div className="flex flex-col gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/60 p-3 text-start">
            <div className="flex items-center justify-between gap-2">
              <span className="cb-body-sm text-[var(--cb-text-secondary)]">
                {t('auth.detectedBracket')}
              </span>
              <Badge variant="cyan" icon={<ShieldCheck size={13} aria-hidden="true" />}>
                {t(`safety.ageBrackets.${ageBracket}`)}
              </Badge>
            </div>
            {under13 && (
              <p className="cb-caption text-[var(--cb-text-secondary)]">
                {t('auth.under13Notice')}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1 text-start">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--cb-accent-coral)] rounded shrink-0"
            />
            <span
              className={`cb-body-sm ${
                submittedAttempt && !termsAccepted
                  ? 'text-[var(--cb-error)]'
                  : 'text-[var(--cb-text-secondary)]'
              }`}
            >
              {t('auth.termsConsent')}
            </span>
          </label>

          {needsParentConsent && (
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={parentConsent}
                onChange={(e) => setParentConsent(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--cb-accent-coral)] rounded shrink-0"
              />
              <span
                className={`cb-body-sm ${
                  submittedAttempt && !parentConsent
                    ? 'text-[var(--cb-error)]'
                    : 'text-[var(--cb-text-secondary)]'
                }`}
              >
                {t('auth.parentConsent')}
              </span>
            </label>
          )}
        </div>
      </form>
    </Modal>
  );
}
