import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64url');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64url'), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const newToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function hmac(v: string): string {
  const secret = process.env.APP_HASH_SECRET;
  if (!secret || secret.length < 16) throw new Error('APP_HASH_SECRET must be set (16+ chars)');
  return createHmac('sha256', secret).update(v).digest('hex');
}

export const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function publicRef(prefix: string): string {
  let s = '';
  for (let i = 0; i < 7; i++) s += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
  return `${prefix}-${s}`;
}
