import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { check, pemFromSecret, token } from '../scripts/asc-key';

/** A key of the kind Apple issues, and the file it would come in. */
const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const p8 = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;

describe('the App Store Connect key, as a secret store hands it back', () => {
  it('is rebuilt into the file Apple issued, whatever happened to its line breaks', () => {
    const lines = p8.trim().split('\n');
    const mangled = {
      untouched: p8,
      'Windows line ends': p8.replace(/\n/g, '\r\n'),
      'line breaks turned into spaces': lines.join(' '),
      'line breaks dropped': lines.join(''),
      'line breaks spelled out': lines.join('\\n'),
      'padded with blank lines': `\n\n  ${p8}\n\n`,
      'the base64 alone': lines.slice(1, -1).join(''),
      'the file in base64': Buffer.from(p8).toString('base64'),
      'the file in base64, wrapped': (Buffer.from(p8).toString('base64').match(/.{1,76}/g) ?? []).join('\n'),
    };
    for (const [how, secret] of Object.entries(mangled)) expect(pemFromSecret(secret), how).toBe(p8);
  });

  it('refuses what is not such a key, without repeating the secret', () => {
    const other = generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    expect(() => pemFromSecret(other)).toThrow(/not an App Store Connect one/);
    for (const junk of ['', 'ABCDE12345', 'not a key at all', p8.slice(0, 120)]) {
      expect(() => pemFromSecret(junk)).toThrow(/not the contents of an AuthKey/);
    }
    try {
      pemFromSecret(p8.slice(0, 120));
    } catch (error) {
      expect((error as Error).message).not.toContain(p8.slice(40, 80));
    }
  });
});

describe('the token sent to App Store Connect', () => {
  it('carries the claims Apple asks for, signed by the key', () => {
    const now = Date.UTC(2026, 11, 18, 9, 0, 0);
    const jwt = token(p8, 'ABCDE12345', '69a6de70-03db-47e3-e053-5b8c7c11a4d1', now);
    const [head, body, signature] = jwt.split('.');
    const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());
    expect(read(head)).toEqual({ alg: 'ES256', kid: 'ABCDE12345', typ: 'JWT' });
    expect(read(body)).toEqual({ iss: '69a6de70-03db-47e3-e053-5b8c7c11a4d1', iat: now / 1000, exp: now / 1000 + 600, aud: 'appstoreconnect-v1' });
    // ES256 is the raw 64-byte signature, not the DER one OpenSSL makes by default.
    const raw = Buffer.from(signature, 'base64url');
    expect(raw.length).toBe(64);
    const open = createPublicKey(pair.publicKey.export({ type: 'spki', format: 'pem' }) as string);
    expect(verify('sha256', Buffer.from(`${head}.${body}`), { key: open, dsaEncoding: 'ieee-p1363' }, raw)).toBe(true);
  });
});

describe('the check made before a build', () => {
  const BUNDLE = 'com.hteisseire.atelierdesponts';
  const apple = (status: number, body: unknown) => {
    const calls: { url: string; auth: string }[] = [];
    const request = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), auth: new Headers(init?.headers).get('Authorization') ?? '' });
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
    return { request, calls };
  };
  const app = (bundleId: string, name: string) => ({ attributes: { bundleId, name } });

  it('passes when the key is accepted and the app has its record', async () => {
    const { request, calls } = apple(200, { data: [app(BUNDLE + '.demo', 'Autre'), app(BUNDLE, 'L’Atelier des Ponts')] });
    expect(await check(p8, 'ABCDE12345', 'issuer', BUNDLE, request)).toEqual({ ok: true, name: 'L’Atelier des Ponts' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('https://api.appstoreconnect.apple.com/v1/apps?filter[bundleId]=com.hteisseire.atelierdesponts');
    expect(calls[0].auth).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  });

  it('says to create the record when the app is not in App Store Connect', async () => {
    for (const data of [[], [app(BUNDLE + '.demo', 'Autre')]]) {
      const verdict = await check(p8, 'ABCDE12345', 'issuer', BUNDLE, apple(200, { data }).request);
      expect(verdict.ok).toBe(false);
      expect(verdict.ok ? '' : verdict.reason).toMatch(/no app with the bundle identifier com\.hteisseire\.atelierdesponts.*create its record/);
    }
  });

  it('says which three values to compare when Apple rejects the key', async () => {
    const verdict = await check(p8, 'ABCDE12345', 'issuer', BUNDLE, apple(401, { errors: [{ title: 'Authentication credentials are missing or invalid.' }] }).request);
    expect(verdict.ok ? '' : verdict.reason).toMatch(/does not recognise this key.*ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY/);
  });

  it('repeats Apple’s own explanation for any other refusal', async () => {
    const refusal = { errors: [{ title: 'Forbidden', detail: 'A required agreement is missing or has expired.' }] };
    const verdict = await check(p8, 'ABCDE12345', 'issuer', BUNDLE, apple(403, refusal).request);
    expect(verdict).toEqual({ ok: false, reason: 'App Store Connect answered 403: A required agreement is missing or has expired.' });
  });

  it('says so when Apple cannot be reached at all', async () => {
    const down = (async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND api.appstoreconnect.apple.com') });
    }) as typeof fetch;
    const verdict = await check(p8, 'ABCDE12345', 'issuer', BUNDLE, down);
    expect(verdict).toEqual({ ok: false, reason: 'App Store Connect cannot be reached from this machine (getaddrinfo ENOTFOUND api.appstoreconnect.apple.com)' });
  });
});
