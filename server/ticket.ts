import crypto from 'node:crypto';
import { TICKET_TTL_SECONDS } from '../src/shared/mpProtocol.ts';

export interface JoinTicketPayload {
  tid: string;
  uid: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  gameId: string;
  version: string;
  roomId: string;
  nonce: string;
  iat: number;
  exp: number;
}

export type TicketVerifyResult =
  | { ok: true; payload: JoinTicketPayload }
  | { ok: false; error: 'malformed' | 'bad_signature' | 'expired' | 'replayed' };

function b64urlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function b64urlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export class TicketSigner {
  private readonly secret: Buffer;
  private readonly usedNonces = new Map<string, number>();

  constructor(secretText?: string) {
    if (secretText && secretText.length >= 16) {
      this.secret = Buffer.from(secretText, 'utf8');
    } else {
      // CSPRNG fallback for single-instance ephemeral environments (never hardcoded)
      this.secret = crypto.randomBytes(32);
    }
  }

  public issue(
    claims: Omit<JoinTicketPayload, 'tid' | 'nonce' | 'iat' | 'exp'>,
    ttlSeconds = TICKET_TTL_SECONDS,
    nowMs = Date.now(),
  ): { token: string; payload: JoinTicketPayload } {
    this.pruneExpiredNonces(nowMs);
    const iat = Math.floor(nowMs / 1000);
    const exp = iat + Math.max(5, Math.min(300, ttlSeconds));
    const payload: JoinTicketPayload = {
      ...claims,
      tid: crypto.randomUUID(),
      nonce: crypto.randomBytes(12).toString('base64url'),
      iat,
      exp,
    };
    const encodedPayload = b64urlEncode(JSON.stringify(payload));
    const sig = this.sign(encodedPayload);
    return {
      token: `${encodedPayload}.${sig}`,
      payload,
    };
  }

  public verifyAndConsume(token: string, nowMs = Date.now()): TicketVerifyResult {
    this.pruneExpiredNonces(nowMs);
    if (typeof token !== 'string' || token.length < 20 || token.length > 2048) {
      return { ok: false, error: 'malformed' };
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
      return { ok: false, error: 'malformed' };
    }
    const [encodedPayload, encodedSig] = parts;
    if (!encodedPayload || !encodedSig) {
      return { ok: false, error: 'malformed' };
    }

    const expectedSig = this.sign(encodedPayload);
    const actualBuf = Buffer.from(encodedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      actualBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(actualBuf, expectedBuf)
    ) {
      return { ok: false, error: 'bad_signature' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(b64urlDecode(encodedPayload));
    } catch {
      return { ok: false, error: 'malformed' };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'malformed' };
    }
    const p = parsed as Partial<JoinTicketPayload>;
    if (
      typeof p.tid !== 'string' ||
      typeof p.uid !== 'string' ||
      typeof p.username !== 'string' ||
      typeof p.displayName !== 'string' ||
      typeof p.isGuest !== 'boolean' ||
      typeof p.gameId !== 'string' ||
      typeof p.version !== 'string' ||
      typeof p.roomId !== 'string' ||
      typeof p.nonce !== 'string' ||
      typeof p.iat !== 'number' ||
      typeof p.exp !== 'number'
    ) {
      return { ok: false, error: 'malformed' };
    }

    const nowSec = Math.floor(nowMs / 1000);
    if (p.exp <= nowSec || p.iat > nowSec + 10) {
      return { ok: false, error: 'expired' };
    }

    if (this.usedNonces.has(p.nonce)) {
      return { ok: false, error: 'replayed' };
    }
    this.usedNonces.set(p.nonce, p.exp * 1000);

    return { ok: true, payload: p as JoinTicketPayload };
  }

  private sign(encodedPayload: string): string {
    return crypto.createHmac('sha256', this.secret).update(encodedPayload).digest('base64url');
  }

  private pruneExpiredNonces(nowMs: number): void {
    for (const [nonce, expiresAtMs] of this.usedNonces.entries()) {
      if (expiresAtMs <= nowMs) {
        this.usedNonces.delete(nonce);
      }
    }
  }
}
