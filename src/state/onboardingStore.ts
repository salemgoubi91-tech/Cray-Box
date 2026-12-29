import { create } from 'zustand';

export type AgeBracket = '5-8' | '9-12' | '13-17' | '18+';
export type GenderOption = 'unspecified' | 'male' | 'female';
export type TwoStepMethod = 'email' | 'authenticator' | 'securityKey';
export type AgeVerifyMethod = 'none' | 'camera' | 'id';
export type PasswordStrength = 'weak' | 'medium' | 'strong';

export interface OnboardingAccount {
  username: string;
  birthDate: string;
  ageYears: number;
  ageBracket: AgeBracket;
  gender: GenderOption;
  parentalConsent: boolean;
  contactSanitizedForUnder13: boolean;
  verifiedEmail: string;
  twoStepEnabled: boolean;
  twoStepMethod: TwoStepMethod;
  recoveryCodes: string[];
  recoveryCodesAcknowledged: boolean;
  ageVerifiedBy: AgeVerifyMethod;
  authMethodUsed: 'password' | 'passkey' | 'quickCode' | 'otp' | 'google' | 'signup';
}

interface OnboardingState {
  account: OnboardingAccount | null;
  signUp: (params: {
    username: string;
    birthDate: string;
    gender: GenderOption;
    parentalConsent: boolean;
    verifiedEmail?: string;
  }) => OnboardingAccount;
  logIn: (params: {
    identifier: string;
    method: 'password' | 'passkey' | 'quickCode' | 'otp' | 'google';
  }) => OnboardingAccount;
  signOut: () => void;
  setAgeBracket: (bracket: AgeBracket, verifiedBy?: AgeVerifyMethod) => void;
  enableTwoStep: (method: TwoStepMethod, verifiedEmail?: string) => string[];
  disableTwoStep: () => void;
  acknowledgeRecoveryCodes: () => void;
}

const STORAGE_KEY = 'craybox-onboarding-account';

export function computeAgeFromBirthDate(birthDateIso: string, now = new Date()): number | null {
  if (!birthDateIso) return null;
  const parsed = new Date(`${birthDateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;

  let age = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export function ageToBracket(ageYears: number): AgeBracket {
  if (ageYears <= 8) return '5-8';
  if (ageYears <= 12) return '9-12';
  if (ageYears <= 17) return '13-17';
  return '18+';
}

export function isUnder13Bracket(bracket: AgeBracket): boolean {
  return bracket === '5-8' || bracket === '9-12';
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (password.length < 8) return 'weak';
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const score = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length;
  if (password.length >= 10 && score >= 3) return 'strong';
  if (score >= 2) return 'medium';
  return 'weak';
}

export function normalizeHandleInput(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
}

export function isValidHandle(raw: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(raw.trim().toLowerCase());
}

export function generateQuickCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function generateSixDigitOtp(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

export function generateRecoveryCodes(count = 6): string[] {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let seg1 = '';
    let seg2 = '';
    for (let j = 0; j < 4; j += 1) {
      seg1 += chars[Math.floor(Math.random() * chars.length)];
      seg2 += chars[Math.floor(Math.random() * chars.length)];
    }
    codes.push(`CB-${seg1}-${seg2}`);
  }
  return codes;
}

function readStoredAccount(): OnboardingAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnboardingAccount;
    if (parsed && typeof parsed.username === 'string' && parsed.ageBracket) {
      return parsed;
    }
  } catch {
    // Ignore invalid cached storage.
  }
  return null;
}

function persistAccount(account: OnboardingAccount | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (account) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors in restricted iframes.
  }
}

function defaultGuestAccount(
  username = 'salem_91',
  method: OnboardingAccount['authMethodUsed'] = 'password',
): OnboardingAccount {
  return {
    username,
    birthDate: '2009-05-14',
    ageYears: 17,
    ageBracket: '13-17',
    gender: 'unspecified',
    parentalConsent: true,
    contactSanitizedForUnder13: false,
    verifiedEmail: `${username}@craybox.example`,
    twoStepEnabled: false,
    twoStepMethod: 'authenticator',
    recoveryCodes: [],
    recoveryCodesAcknowledged: false,
    ageVerifiedBy: 'none',
    authMethodUsed: method,
  };
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  account: readStoredAccount(),

  signUp: ({ username, birthDate, gender, parentalConsent, verifiedEmail }) => {
    const ageYears = computeAgeFromBirthDate(birthDate) ?? 13;
    const ageBracket = ageToBracket(ageYears);
    const under13 = isUnder13Bracket(ageBracket);
    const next: OnboardingAccount = {
      username: normalizeHandleInput(username) || 'player_01',
      birthDate,
      ageYears,
      ageBracket,
      gender,
      parentalConsent: ageYears < 18 ? parentalConsent : true,
      // Automatically delete sensitive contact fields for ages 5-12
      contactSanitizedForUnder13: under13,
      verifiedEmail: under13 ? '' : verifiedEmail ?? '',
      twoStepEnabled: false,
      twoStepMethod: 'authenticator',
      recoveryCodes: [],
      recoveryCodesAcknowledged: false,
      ageVerifiedBy: 'none',
      authMethodUsed: 'signup',
    };
    persistAccount(next);
    set({ account: next });
    return next;
  },

  logIn: ({ identifier, method }) => {
    const cleanHandle = normalizeHandleInput(identifier.split('@')[0] || identifier) || 'salem_91';
    const existing = get().account;
    const next: OnboardingAccount = existing
      ? {
          ...existing,
          username: cleanHandle,
          authMethodUsed: method,
        }
      : {
          ...defaultGuestAccount(cleanHandle, method),
          verifiedEmail: identifier.includes('@') ? identifier.trim() : `${cleanHandle}@craybox.example`,
        };
    persistAccount(next);
    set({ account: next });
    return next;
  },

  signOut: () => {
    persistAccount(null);
    set({ account: null });
  },

  setAgeBracket: (bracket, verifiedBy) => {
    const current = get().account ?? defaultGuestAccount();
    const under13 = isUnder13Bracket(bracket);
    const ageMap: Record<AgeBracket, number> = {
      '5-8': 7,
      '9-12': 11,
      '13-17': 15,
      '18+': 21,
    };
    const next: OnboardingAccount = {
      ...current,
      ageBracket: bracket,
      ageYears: ageMap[bracket],
      contactSanitizedForUnder13: under13,
      verifiedEmail: under13 ? '' : current.verifiedEmail,
      ageVerifiedBy: verifiedBy ?? current.ageVerifiedBy,
    };
    persistAccount(next);
    set({ account: next });
  },

  enableTwoStep: (method, verifiedEmail) => {
    const current = get().account ?? defaultGuestAccount();
    const recoveryCodes = generateRecoveryCodes(6);
    const next: OnboardingAccount = {
      ...current,
      twoStepEnabled: true,
      twoStepMethod: method,
      verifiedEmail: current.contactSanitizedForUnder13
        ? ''
        : verifiedEmail ?? current.verifiedEmail,
      recoveryCodes,
      recoveryCodesAcknowledged: false,
    };
    persistAccount(next);
    set({ account: next });
    return recoveryCodes;
  },

  disableTwoStep: () => {
    const current = get().account;
    if (!current) return;
    const next: OnboardingAccount = {
      ...current,
      twoStepEnabled: false,
      recoveryCodes: [],
      recoveryCodesAcknowledged: false,
    };
    persistAccount(next);
    set({ account: next });
  },

  acknowledgeRecoveryCodes: () => {
    const current = get().account;
    if (!current) return;
    const next: OnboardingAccount = {
      ...current,
      recoveryCodes: [],
      recoveryCodesAcknowledged: true,
    };
    persistAccount(next);
    set({ account: next });
  },
}));
