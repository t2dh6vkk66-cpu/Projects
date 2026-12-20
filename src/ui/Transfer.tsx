import { useRef, useState } from 'preact/hooks';
import { exportProgress, importProgress } from '../state/progress';
import { CodeError } from '../state/transfer';
import { IconCheck } from './icons';

/**
 * The progression as a code, to carry it where the game runs elsewhere: another address, another
 * device, the app. One panel at a time: the code to take away, or the box a code is pasted into.
 */
export function Transfer({ keys }: { keys: readonly string[] }) {
  const [panel, setPanel] = useState<null | 'out' | 'in'>(null);
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const canShare = typeof navigator.share === 'function';

  const takeAway = async () => {
    setNote('');
    setCode('');
    setPanel('out');
    setCode(await exportProgress());
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setNote('Code copié. Là où tu veux retrouver ta progression : Réglages, puis « Importer ».');
    } catch {
      // No clipboard here (an old browser, a page that is not secure): the player copies by hand.
      box.current?.focus();
      box.current?.select();
      setNote('Sélectionne tout le code, puis copie-le.');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ text: code });
    } catch {
      // The sheet was closed without choosing: nothing to say.
    }
  };
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) setCode(text.trim());
    } catch {
      box.current?.focus();
      setNote('Touche la case, puis « Coller ».');
    }
  };
  const bring = async () => {
    try {
      const got = await importProgress(code, keys);
      const stars = got.stars > 0 ? `${got.stars} étoile${got.stars > 1 ? 's' : ''} de plus` : '';
      const bridges = got.bridges > 0 ? `${got.bridges} pont${got.bridges > 1 ? 's' : ''} retrouvé${got.bridges > 1 ? 's' : ''}` : '';
      setNote(stars || bridges ? `Progression importée : ${[stars, bridges].filter(Boolean).join(', ')}.` : 'Ce code n’apporte rien de plus que ce que tu as déjà.');
      setCode('');
      setPanel(null);
    } catch (e) {
      setNote(
        e instanceof CodeError && e.fault === 'unsupported'
          ? 'Ce navigateur ne sait pas lire ce code : il lui faut une version plus récente.'
          : 'Ce code n’est pas reconnu. Copie-le en entier, depuis « Exporter », et recommence.',
      );
    }
  };
  const close = () => {
    setPanel(null);
    setCode('');
    setNote('');
  };

  return (
    <div class="transfer">
      <p>Pour retrouver tes étoiles et tes ponts sur un autre appareil ou à une autre adresse : exporte-les ici sous la forme d’un code, puis importe ce code là-bas.</p>
      {panel === null && (
        <div class="row">
          <button class="btn ghost" onClick={takeAway}>
            Exporter
          </button>
          <button
            class="btn ghost"
            onClick={() => {
              setNote('');
              setCode('');
              setPanel('in');
            }}
          >
            Importer
          </button>
        </div>
      )}
      {panel === 'out' && (
        <>
          <textarea ref={box} class="code-box" readOnly value={code} aria-label="Code de ta progression" placeholder="Un instant…" onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
          <div class="row end">
            <button class="btn ghost" onClick={close}>
              Fermer
            </button>
            {canShare && (
              <button class="btn ghost" disabled={!code} onClick={share}>
                Partager
              </button>
            )}
            <button class="btn primary" disabled={!code} onClick={copy}>
              Copier
            </button>
          </div>
        </>
      )}
      {panel === 'in' && (
        <>
          <textarea
            ref={box}
            class="code-box"
            value={code}
            aria-label="Code à importer"
            placeholder="Colle ici le code"
            autocapitalize="off"
            autocomplete="off"
            autocorrect="off"
            spellcheck={false}
            onInput={(e) => setCode((e.target as HTMLTextAreaElement).value)}
          />
          <div class="row end">
            <button class="btn ghost" onClick={close}>
              Annuler
            </button>
            <button class="btn ghost" onClick={paste}>
              Coller
            </button>
            <button class="btn primary" disabled={!code.trim()} onClick={bring}>
              <IconCheck size={18} /> Importer
            </button>
          </div>
        </>
      )}
      {note && (
        <p class="transfer-note" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
