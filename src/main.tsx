import { render } from 'preact';
import { sfx } from './audio/sfx';
import { initNative, isNative } from './native';
import { hydrate } from './state/progress';
import './styles.css';
import { App, goBack } from './ui/App';
import { installPressGuard } from './ui/press';
import { installTypography } from './ui/typography';

// Safari pinch-zooms the whole page unless these gestures are cancelled.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
// No menu on a long press, except where text is typed or pasted (the code of a progression, in the settings).
document.addEventListener('contextmenu', (e) => {
  if (!(e.target instanceof Element && e.target.closest('textarea, input'))) e.preventDefault();
});

installPressGuard();
installTypography();

initNative({
  onBack: goBack,
  onPause: () => sfx.suspend(),
  onResume: () => sfx.resume(),
});

// The first screen is drawn in the game's own typeface. The file ships with the app, so this
// takes a few milliseconds; the wait is bounded all the same.
const typeface = Promise.race([
  document.fonts.load('700 1rem Nunito').catch(() => undefined),
  new Promise((resolve) => setTimeout(resolve, 600)),
]);

Promise.allSettled([hydrate(), typeface]).then(() => render(<App />, document.getElementById('app')!));

if (!isNative && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline play is a bonus; the game works without it.
    });
  });
}
