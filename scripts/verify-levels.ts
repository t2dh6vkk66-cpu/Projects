/**
 * Checks every level from the command line:
 *   npx tsx scripts/verify-levels.ts            all levels
 *   npx tsx scripts/verify-levels.ts <id>       one level, with details
 *   npx tsx scripts/verify-levels.ts <id> prune look for a cheaper bridge by removing members
 *   npx tsx scripts/verify-levels.ts all expert  refresh tests/expert-designs/<world>.json: for every level
 *                                                whose reference bridge costs more than the expert
 *                                                budget, a bridge that proves three stars can be won
 */
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { LEVELS, WORLDS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { designCost, memberLength } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import { nodeKey, type Design, type DesignMember } from '../src/sim/types';
import { EXPERT_DIR, loadExpert, worldSlug } from '../tests/expert';

const pct = (u: number) => (u * 100).toFixed(0) + '%';
const name = (m: DesignMember) => `${m.mat[0]}(${m.x1},${m.y1}>${m.x2},${m.y2})`;

function describe(level: LevelDef, design: Design, label: string, detail: boolean): boolean {
  const r = runDesign(level, design, 80);
  const all = [...(level.preset ?? []), ...design.members];
  const ok = r.status === 'success';
  const intact = r.breaks.length === 0;
  console.log(
    `  ${label.padEnd(12)} ${ok ? (intact ? 'OK    ' : 'BROKEN') : 'FAIL  '} ${(r.failReason ?? '').padEnd(8)} t=${r.time.toFixed(1).padStart(5)}s cost=${String(r.cost).padStart(6)}€ peak=${pct(r.peakUtil).padStart(5)}`,
  );
  if (detail || !ok || !intact) {
    const ranked = r.peaks
      .map((p, i) => ({ p, m: all[i] }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 8)
      .map(({ p, m }) => `${name(m)}=${pct(p)}`)
      .join(' ');
    console.log('     top: ' + ranked);
    if (r.breaks.length) console.log('     breaks: ' + r.breaks.slice(0, 5).map((b) => `${name(all[b.source])} ${b.mode}@${b.t.toFixed(2)}`).join('; '));
  }
  return ok && intact;
}

/**
 * A fitting needs a joint to sit on: a counterweight, a lock or a hinge whose joint has no bar
 * left is dropped, as the editor drops it. The engine takes no notice of it either way; the
 * bridge on file is then one a player can build, and is not charged for what is not there.
 */
function settled(level: LevelDef, d: Design): Design {
  const joints = new Set<string>();
  for (const m of [...(level.preset ?? []), ...d.members]) joints.add(nodeKey(m.x1, m.y1)).add(nodeKey(m.x2, m.y2));
  const on = <T extends { x: number; y: number }>(list: T[] | undefined): T[] | undefined => {
    const kept = list?.filter((f) => joints.has(nodeKey(f.x, f.y)));
    return kept?.length ? kept : undefined;
  };
  const { weights, hinges, locks, ...bars } = d;
  const [w, h, l] = [on(weights), on(hinges), on(locks)];
  return { ...bars, ...(w && { weights: w }), ...(h && { hinges: h }), ...(l && { locks: l }) };
}

/** Greedy search for a cheaper working bridge: drop the priciest members that are not needed. */
function prune(level: LevelDef, quiet = false): Design {
  let members = level.solution.members.slice();
  const floats = level.solution.floats.slice();
  // What a bridge that moves has on its joints stays as it is while its joint does: only bars are taken away.
  const { weights, hinges, locks } = level.solution;
  const fitted = (list: DesignMember[]): Design => settled(level, { members: list, floats, ...(weights && { weights }), ...(hinges && { hinges }), ...(locks && { locks }) });
  const works = (list: DesignMember[]) => {
    const r = runDesign(level, fitted(list), 80);
    return r.status === 'success' && r.breaks.length === 0;
  };
  let improved = true;
  while (improved) {
    improved = false;
    const order = members
      .map((m, i) => ({ m, i, cost: memberLength(m) * MATERIALS[m.mat].cost }))
      .filter(({ m }) => m.mat !== 'road')
      .sort((a, b) => b.cost - a.cost);
    for (const { i, m } of order) {
      const trial = members.filter((_, k) => k !== i);
      if (works(trial)) {
        members = trial;
        improved = true;
        if (!quiet) console.log(`   removed ${name(m)} → ${designCost(fitted(members))}€`);
        break;
      }
      // A steel member might be enough in wood.
      if (m.mat === 'steel' && level.materials.includes('wood') && memberLength(m) <= MATERIALS.wood.maxLength) {
        const swapped = members.map((q, k) => (k === i ? { ...q, mat: 'wood' as const } : q));
        if (works(swapped)) {
          members = swapped;
          improved = true;
          if (!quiet) console.log(`   ${name(m)} → wood → ${designCost(fitted(members))}€`);
          break;
        }
      }
    }
  }
  if (!quiet) console.log('   pruned design: ' + members.filter((m) => m.mat !== 'road').map(name).join(' '));
  describe(level, fitted(members), 'pruned', !quiet);
  return fitted(members);
}


/** Keeps a proven three-star bridge on file for each level whose reference bridge is too dear. */
function refreshExpert(): number {
  const saved = loadExpert();
  const next: Record<string, Design> = {};
  let missing = 0;
  const wins = (level: LevelDef, design: Design) => {
    const r = runDesign(level, design, 80);
    return r.status === 'success' && r.breaks.length === 0 && designCost(design) <= level.expertBudget;
  };
  for (const level of LEVELS) {
    if (designCost(level.solution) <= level.expertBudget) continue;
    const kept = saved[level.id] && settled(level, saved[level.id]);
    if (kept && wins(level, kept)) {
      next[level.id] = kept;
      console.log(`${level.id}: kept, ${designCost(kept)}€ ≤ ${level.expertBudget}€`);
      continue;
    }
    console.log(`${level.id}: searching…`);
    const found = prune(level, true);
    if (wins(level, found)) {
      next[level.id] = found;
      console.log(`${level.id}: found, ${designCost(found)}€ ≤ ${level.expertBudget}€`);
    } else {
      console.log(`${level.id}: !! no bridge within ${level.expertBudget}€ (best ${designCost(found)}€); add one by hand`);
      missing++;
    }
  }
  // One file per world, named after it: two people working on two worlds do not touch the same file.
  for (const file of readdirSync(EXPERT_DIR)) if (file.endsWith('.json')) rmSync(EXPERT_DIR + file);
  for (const world of WORLDS) {
    const mine = Object.fromEntries(LEVELS.filter((l) => l.world === world.id && next[l.id]).map((l) => [l.id, next[l.id]]));
    if (Object.keys(mine).length) writeFileSync(EXPERT_DIR + worldSlug(world.name) + '.json', JSON.stringify(mine, null, 1) + '\n');
  }
  return missing;
}

const only = process.argv[2] === 'all' ? undefined : process.argv[2];
const mode = process.argv[3];
if (mode === 'expert') process.exit(refreshExpert() ? 1 : 0);
let failures = 0;
LEVELS.forEach((level, i) => {
  if (only && level.id !== only) return;
  const cost = designCost(level.solution);
  console.log(`${String(i + 1).padStart(2)}. ${level.id}  budget ${level.budget}€, expert ${level.expertBudget}€, solution ${cost}€`);
  if (!describe(level, level.solution, 'solution', !!only)) failures++;
  if (cost > level.budget) {
    console.log('     !! solution is over budget');
    failures++;
  }
  const bare: Design = { members: level.solution.members.filter((m) => m.mat === 'road'), floats: [] };
  if (bare.members.length < level.solution.members.length || level.solution.floats.length > 0) {
    const r = runDesign(level, bare, 80);
    if (r.status === 'success') {
      console.log('     !! the bare deck is enough to cross');
      failures++;
    }
  }
  if (mode === 'prune') prune(level);
});
if (failures) {
  console.log(`\n${failures} problem(s)`);
  process.exit(1);
}
