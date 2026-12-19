import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Design } from '../src/sim/types';

/** Where the bridges that prove the third star are kept: one file per world, named after it. */
export const EXPERT_DIR = fileURLToPath(new URL('./expert-designs/', import.meta.url));

/** The name of a world's file: its name without accents, in lower case, words joined by hyphens. */
export function worldSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Every bridge on file, by level id. */
export function loadExpert(): Record<string, Design> {
  const all: Record<string, Design> = {};
  for (const file of readdirSync(EXPERT_DIR).sort()) {
    if (file.endsWith('.json')) Object.assign(all, JSON.parse(readFileSync(EXPERT_DIR + file, 'utf8')));
  }
  return all;
}
