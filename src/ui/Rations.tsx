import type { LevelDef } from '../data/level-types';
import { allowances, constraintLines, leftLabel, type Rationed } from '../data/limits';
import type { Game } from '../game/game';
import './rations.css';

/**
 * What is left of something the site rations, on its button of the building bar: a tag that
 * counts down as the bridge grows, and turns red once there is none left.
 */
export function RationLeft({ game, level, pick }: { game: Game; level: LevelDef; pick: Rationed }) {
  // Read again after every change to the bridge.
  const edits = game.edits.value;
  if (!level.limits?.[pick] || edits < 0) return null;
  const a = allowances(level.limits, game.editor).find((x) => x.pick === pick)!;
  const none = a.left < (a.metres ? 0.1 : 1);
  return (
    <span class={'mat-left' + (none ? ' none' : '')} role="status" aria-label={a.metres ? `Il en reste ${leftLabel(a)}` : `Il en reste ${a.left}`}>
      <small>reste</small> {leftLabel(a)}
    </span>
  );
}

/** The constraints of a site, as rows of the table of its brief: what it rations, the zones it forbids. */
export function ConstraintRows({ level }: { level: LevelDef }) {
  return (
    <>
      {constraintLines(level).map((c) => (
        <div key={c.title + c.text} class="constraint">
          <dt>{c.title}</dt>
          <dd>{c.text}</dd>
        </div>
      ))}
    </>
  );
}
