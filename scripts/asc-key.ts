/**
 * The App Store Connect API key, for scripts/ios-testflight.sh.
 *
 *   node scripts/asc-key.ts write <file>              writes $ASC_PRIVATE_KEY as the .p8 file Apple issued
 *   node scripts/asc-key.ts check <file> <bundle id>  asks Apple whether the key works and the app has its record
 *
 * Both fail in seconds, with a sentence that says what to fix: after a ten-minute
 * build, Xcode's own account of a wrong key or a missing record is hard to read.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const API = 'https://api.appstoreconnect.apple.com';

/**
 * The first and the last line of a key file. They are put together here rather than written out:
 * the tools that look for keys left in a repository take the written-out line for a key.
 */
const DASHES = '-'.repeat(5);
const edge = (word: 'BEGIN' | 'END'): string => `${DASHES}${word} PRIVATE KEY${DASHES}`;

/**
 * Rebuilds the key file from what a secret store kept of it. Pasted into a one-line
 * field, a .p8 loses its line breaks, or has them turned into spaces or into the two
 * characters "\n"; some stores only take base64.
 */
export function pemFromSecret(secret: string): string {
  let text = secret.trim();
  if (!text.includes('PRIVATE KEY')) {
    const decoded = Buffer.from(text.replace(/\s+/g, ''), 'base64').toString('latin1');
    if (decoded.includes('PRIVATE KEY')) text = decoded;
  }
  const body = text
    .replace(/\\n/g, '')
    .replace(/-----[A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const pem = `${edge('BEGIN')}\n${(body.match(/.{1,64}/g) ?? []).join('\n')}\n${edge('END')}\n`;
  let curve: string | undefined;
  try {
    curve = createPrivateKey(pem).asymmetricKeyDetails?.namedCurve;
  } catch {
    throw new Error('ASC_PRIVATE_KEY is not the contents of an AuthKey_….p8 file');
  }
  if (curve !== 'prime256v1') throw new Error('ASC_PRIVATE_KEY is a private key, but not an App Store Connect one');
  return pem;
}

/** A token App Store Connect accepts for the next ten minutes. */
export function token(pem: string, keyId: string, issuerId: string, now = Date.now()): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const issued = Math.floor(now / 1000);
  const claims = part({ alg: 'ES256', kid: keyId, typ: 'JWT' }) + '.' + part({ iss: issuerId, iat: issued, exp: issued + 600, aud: 'appstoreconnect-v1' });
  const signature = sign('sha256', Buffer.from(claims), { key: createPrivateKey(pem), dsaEncoding: 'ieee-p1363' });
  return claims + '.' + signature.toString('base64url');
}

export type Verdict = { ok: true; name: string } | { ok: false; reason: string };

/** Asks App Store Connect whether it accepts the key, and whether the app has its record there. */
export async function check(pem: string, keyId: string, issuerId: string, bundleId: string, request: typeof fetch = fetch): Promise<Verdict> {
  let response: Response;
  try {
    response = await request(`${API}/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&fields[apps]=name,bundleId&limit=200`, {
      headers: { Authorization: 'Bearer ' + token(pem, keyId, issuerId) },
    });
  } catch (error) {
    const cause = error instanceof Error ? ((error.cause as Error | undefined)?.message ?? error.message) : String(error);
    return { ok: false, reason: `App Store Connect cannot be reached from this machine (${cause})` };
  }
  if (response.status === 401) {
    return { ok: false, reason: 'Apple does not recognise this key: ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY must come from the same key, and the key must not have been revoked' };
  }
  const answer = (await response.json().catch(() => ({}))) as {
    data?: { attributes: { name: string; bundleId: string } }[];
    errors?: { title?: string; detail?: string }[];
  };
  if (!response.ok) {
    const said = answer.errors?.[0];
    return { ok: false, reason: `App Store Connect answered ${response.status}: ${said?.detail ?? said?.title ?? 'no explanation'}` };
  }
  // The filter also returns apps whose identifier merely starts with the one asked for.
  const app = answer.data?.find((a) => a.attributes.bundleId === bundleId);
  if (!app) return { ok: false, reason: `App Store Connect has no app with the bundle identifier ${bundleId} yet: create its record there first (Apps, +, New App)` };
  return { ok: true, name: app.attributes.name };
}

async function main([command, file, bundleId]: string[]): Promise<void> {
  const env = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  if (command === 'write' && file) {
    writeFileSync(file, pemFromSecret(env('ASC_PRIVATE_KEY')), { mode: 0o600 });
  } else if (command === 'check' && file && bundleId) {
    const verdict = await check(readFileSync(file, 'utf8'), env('ASC_KEY_ID'), env('ASC_ISSUER_ID'), bundleId);
    if (!verdict.ok) throw new Error(verdict.reason);
    console.log(`the key is accepted, and ${bundleId} is "${verdict.name}" in App Store Connect`);
  } else {
    throw new Error('usage: asc-key.ts write <file> | check <file> <bundle id>');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error: Error) => {
    console.error('error: ' + error.message);
    process.exit(1);
  });
}
