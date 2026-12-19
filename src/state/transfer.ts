import { MATERIALS } from '../sim/materials';
import type { Counterweight, Design, DesignMember } from '../sim/types';
import type { LevelProgress } from './progress';

/**
 * A player's progression as a code that can be copied from one place where the game runs and
 * pasted into another: another web address, another device, the app.
 *
 * The code is text: a mark that says how it was packed, then the progression as JSON, deflated
 * where the browser can, in base64 with the URL alphabet. A code may come from anywhere, so what
 * is read from one is checked piece by piece, and what does not have the shape of a progression
 * is left out.
 */

export interface Carried {
  /** Stars, best cost, hints and attempts, under the names levels are kept by (`levelKey`). */
  levels: Record<string, LevelProgress>;
  /** The bridges left on the sites, under the same names. */
  designs: Record<string, Design>;
  /** Notebook pages already opened. */
  seenLessons: string[];
}

const PACKED = 'PONTS1.';
const PLAIN = 'PONTS0.';
/** No progression is anywhere near this long once unpacked; a code that claims more is not one. */
const LONGEST = 8e6;

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64 = (text: string): Uint8Array => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

async function through(stream: GenericTransformStream, bytes: Uint8Array, limit = Infinity): Promise<Uint8Array> {
  const writer = (stream.writable as WritableStream<Uint8Array>).getWriter();
  void writer.write(bytes).catch(() => undefined);
  void writer.close().catch(() => undefined);
  const reader = (stream.readable as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      void reader.cancel().catch(() => undefined);
      throw new Error('too long');
    }
    parts.push(value);
  }
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export async function encodeProgress(carried: Carried): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(carried));
  if (typeof CompressionStream === 'function') {
    try {
      return PACKED + toBase64(await through(new CompressionStream('deflate-raw'), bytes));
    } catch {
      // A browser that has the class but not this format: the code goes unpacked.
    }
  }
  return PLAIN + toBase64(bytes);
}

/** Why a code could not be read: it is not one of ours, or this browser cannot unpack it. */
export type CodeFault = 'unknown' | 'unsupported';

export class CodeError extends Error {
  constructor(readonly fault: CodeFault) {
    super(fault);
  }
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const point = (p: unknown): p is { x: number; y: number } => !!p && typeof p === 'object' && finite((p as { x: unknown }).x) && finite((p as { y: unknown }).y);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanMember(raw: unknown): DesignMember | null {
  if (!record(raw)) return null;
  const { x1, y1, x2, y2, mat, stroke } = raw;
  if (!finite(x1) || !finite(y1) || !finite(x2) || !finite(y2)) return null;
  if (typeof mat !== 'string' || !Object.prototype.hasOwnProperty.call(MATERIALS, mat)) return null;
  const member: DesignMember = { x1, y1, x2, y2, mat: mat as DesignMember['mat'] };
  if (finite(stroke)) member.stroke = stroke;
  return member;
}

/** A bridge read from a code, or null when it is not one: a single piece that is not a piece spoils it. */
export function cleanDesign(raw: unknown): Design | null {
  if (!record(raw) || !Array.isArray(raw.members) || raw.members.length > 4000) return null;
  const members: DesignMember[] = [];
  for (const m of raw.members) {
    const member = cleanMember(m);
    if (!member) return null;
    members.push(member);
  }
  const points = (list: unknown): { x: number; y: number }[] | null => {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > 1000 || !list.every(point)) return null;
    return list.map((p) => ({ x: p.x, y: p.y }));
  };
  const floats = points(raw.floats);
  const hinges = points(raw.hinges);
  const locks = points(raw.locks);
  if (!floats || !hinges || !locks) return null;
  const design: Design = { members, floats };
  if (raw.weights !== undefined) {
    if (!Array.isArray(raw.weights) || raw.weights.length > 200) return null;
    const weights: Counterweight[] = [];
    for (const w of raw.weights) {
      if (!point(w) || !finite((w as { mass?: unknown }).mass)) return null;
      weights.push({ x: w.x, y: w.y, mass: (w as unknown as { mass: number }).mass });
    }
    if (weights.length) design.weights = weights;
  }
  if (hinges.length) design.hinges = hinges;
  if (locks.length) design.locks = locks;
  return design;
}

function cleanProgress(raw: unknown): LevelProgress | null {
  if (!record(raw) || !record(raw.stars)) return null;
  const { crossed, intact, thrifty } = raw.stars;
  const count = (n: unknown) => (finite(n) && n >= 0 ? Math.min(1e6, Math.floor(n)) : 0);
  return {
    stars: { crossed: crossed === true, intact: intact === true, thrifty: thrifty === true },
    bestCost: finite(raw.bestCost) && raw.bestCost >= 0 ? raw.bestCost : null,
    hints: Math.min(3, count(raw.hints)),
    attempts: count(raw.attempts),
  };
}

const name = (key: string): boolean => key.length > 0 && key.length <= 80 && key !== '__proto__' && key !== 'constructor' && key !== 'prototype';

/** What a parsed code holds, with everything that is not a progression left out. */
export function cleanCarried(raw: unknown): Carried | null {
  if (!record(raw) || !record(raw.levels)) return null;
  const carried: Carried = { levels: {}, designs: {}, seenLessons: [] };
  for (const [key, value] of Object.entries(raw.levels)) {
    const progress = name(key) ? cleanProgress(value) : null;
    if (progress) carried.levels[key] = progress;
  }
  if (record(raw.designs)) {
    for (const [key, value] of Object.entries(raw.designs)) {
      const design = name(key) ? cleanDesign(value) : null;
      if (design) carried.designs[key] = design;
    }
  }
  if (Array.isArray(raw.seenLessons)) carried.seenLessons = raw.seenLessons.filter((id): id is string => typeof id === 'string' && name(id)).slice(0, 500);
  return carried;
}

export async function decodeProgress(code: string): Promise<Carried> {
  // A code pasted from a message may have been cut into lines, or carry a space at either end.
  const text = code.replace(/\s+/g, '');
  const packed = text.startsWith(PACKED);
  if (!packed && !text.startsWith(PLAIN)) throw new CodeError('unknown');
  let bytes: Uint8Array;
  try {
    bytes = fromBase64(text.slice(PACKED.length));
  } catch {
    throw new CodeError('unknown');
  }
  if (packed) {
    if (typeof DecompressionStream !== 'function') throw new CodeError('unsupported');
    try {
      bytes = await through(new DecompressionStream('deflate-raw'), bytes, LONGEST);
    } catch {
      throw new CodeError('unknown');
    }
  }
  if (bytes.length > LONGEST) throw new CodeError('unknown');
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new CodeError('unknown');
  }
  const carried = cleanCarried(parsed);
  if (!carried) throw new CodeError('unknown');
  return carried;
}

/**
 * What a player has here and what a code brings, put together: nothing won is ever lost. Stars
 * add up, the best cost is the lower one, and a bridge left on a site here stays: the code's
 * bridge only goes where there is none.
 */
export function mergeCarried(here: Carried, brought: Carried): Carried {
  const levels: Record<string, LevelProgress> = { ...here.levels };
  for (const [key, theirs] of Object.entries(brought.levels)) {
    const mine = levels[key];
    if (!mine) {
      levels[key] = theirs;
      continue;
    }
    const costs = [mine.bestCost, theirs.bestCost].filter((c): c is number => c !== null);
    levels[key] = {
      stars: { crossed: mine.stars.crossed || theirs.stars.crossed, intact: mine.stars.intact || theirs.stars.intact, thrifty: mine.stars.thrifty || theirs.stars.thrifty },
      bestCost: costs.length ? Math.min(...costs) : null,
      hints: Math.max(mine.hints, theirs.hints),
      attempts: Math.max(mine.attempts, theirs.attempts),
    };
  }
  const designs: Record<string, Design> = { ...brought.designs, ...here.designs };
  const seenLessons = [...new Set([...here.seenLessons, ...brought.seenLessons])];
  return { levels, designs, seenLessons };
}
