import { options } from 'preact';

const NBSP = '\u00a0';

/**
 * French typography: the space before : ; ! ? » and after «, and the one between a number
 * and its unit, must never end a line.
 */
export function typo(text: string): string {
  if (text.indexOf(' ') < 0) return text;
  return text
    .replace(/ ([:;!?»])/g, NBSP + '$1')
    .replace(/« /g, '«' + NBSP)
    .replace(/(\d) (?=[€%×÷]|(?:km\/h|m\/s|cm|km|kg|kN|m|t|N|s)(?![\wà-ÿ]))/g, '$1' + NBSP)
    .replace(/([×÷]) (?=\d)/g, '$1' + NBSP);
}

/** Applies the rules above to every piece of text the interface displays. */
export function installTypography(): void {
  const next = options.vnode;
  options.vnode = (vnode) => {
    if (typeof vnode.type === 'string') {
      const props = vnode.props as { children?: unknown };
      const children = props.children;
      if (typeof children === 'string') props.children = typo(children);
      else if (Array.isArray(children)) {
        let out: unknown[] | null = null;
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (typeof child !== 'string') continue;
          const fixed = typo(child);
          if (fixed !== child) {
            out ??= children.slice();
            out[i] = fixed;
          }
        }
        if (out) props.children = out;
      }
    }
    next?.(vnode);
  };
}
