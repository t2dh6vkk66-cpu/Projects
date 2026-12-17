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
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 500,
      launchFadeOutDuration: 250,
      backgroundColor: '#6fb7ee',
      showSpinner: false,
    },
  },
};

export default config;
