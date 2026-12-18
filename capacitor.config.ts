import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hteisseire.atelierdesponts',
  appName: 'Atelier des Ponts',
  webDir: 'dist',
  // Shown behind the web view until the first frame: the colour of the game's sky.
  backgroundColor: '#6fb7ee',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    // A game uses the whole screen: no status bar, and a dimmed home indicator.
    SystemBars: {
      hidden: true,
      animation: 'NONE',
    },
    // The game lifts the launch screen itself, once its first scene is drawn (sceneDrawn in
    // src/native.ts). The duration is only the limit after which the system lifts it anyway, on
    // whatever is there. It leaves room for the slowest start: the first launch on a simulator
    // that had just been created took more than 3 s to load the page.
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 10000,
      launchFadeOutDuration: 250,
      backgroundColor: '#6fb7ee',
      showSpinner: false,
    },
  },
};

export default config;
