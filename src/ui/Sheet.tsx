import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

interface Props {
  class?: string;
  onClose: () => void;
  /** The content, given a function that closes the sheet with its exit animation. */
  children: (close: () => void) => ComponentChildren;
}

const EXIT_MS = 170;

/** A card over a dimmed screen. It slides in, and slides out before it is removed. */
export function Sheet({ class: extra = '', onClose, children }: Props) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = () => {
    if (timer.current) return;
    setClosing(true);
    timer.current = window.setTimeout(() => latest.current(), EXIT_MS);
  };
  return (
    <div class={'scrim' + (closing ? ' closing' : '')} onClick={close}>
      <div class={'sheet ' + extra} onClick={(e) => e.stopPropagation()}>
        {children(close)}
      </div>
    </div>
  );
}
