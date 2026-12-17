import { render } from 'preact';
import { sfx } from './audio/sfx';
import { initNative, isNative } from './native';
import { hydrate } from './state/progress';
import './styles.css';
import { App, goBack } from './ui/App';

// Safari pinch-zooms the whole page unless these gestures are cancelled.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('contextmenu', (e) => e.preventDefault());

initNative({
  onBack: goBack,
  onPause: () => sfx.suspend(),
  onResume: () => sfx.resume(),
});

hydrate().finally(() => render(<App />, document.getElementById('app')!));

if (!isNative && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline play is a bonus; the game works without it.
    });
  });
}
