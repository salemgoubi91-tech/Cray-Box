import { CHAT_MAX_LEN } from '../src/shared/mpProtocol.ts';

// Minimal starter profanity / abuse filter (English & Arabic)
// Normalizes simple repeated chars and masks matches with asterisks.
const BLOCKED_EN_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'whore',
  'nigger',
  'faggot',
  'idiot',
  'stupid',
  'scam',
  'hack',
];

const BLOCKED_AR_TERMS = [
  'كلب',
  'حمار',
  'غبي',
  'احمق',
  'أحمق',
  'يلعن',
  'لعنة',
  'شتيمة',
  'تبا',
  'نصاب',
  'هكر',
];

const EN_PATTERNS = BLOCKED_EN_TERMS.map((term) => new RegExp(`\\b${term}\\b`, 'gi'));

export interface FilteredChatResult {
  text: string;
  filtered: boolean;
  empty: boolean;
}

export function stripControlChars(raw: string): string {
  // Remove ASCII control chars (except normal space) and zero-width characters
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterChatText(raw: string, maxLen = CHAT_MAX_LEN): FilteredChatResult {
  const cleaned = stripControlChars(raw).slice(0, maxLen);
  if (!cleaned) {
    return { text: '', filtered: false, empty: true };
  }

  let output = cleaned;
  let filtered = false;

  // Mask English whole words
  for (const re of EN_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(output)) {
      filtered = true;
      re.lastIndex = 0;
      output = output.replace(re, (match) => '*'.repeat(match.length));
    }
  }

  // Mask Arabic abusive terms
  for (const term of BLOCKED_AR_TERMS) {
    if (output.includes(term)) {
      filtered = true;
      output = output.split(term).join('*'.repeat(Math.max(3, term.length)));
    }
  }

  // Neutralize simple URL phishing/spam links in public chat
  const urlRe = /\b(?:https?:\/\/|www\.)\S+/gi;
  if (urlRe.test(output)) {
    filtered = true;
    urlRe.lastIndex = 0;
    output = output.replace(urlRe, '[رابط محجوب]');
  }

  return {
    text: output,
    filtered,
    empty: output.length === 0,
  };
}
