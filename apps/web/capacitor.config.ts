import type { CapacitorConfig } from '@capacitor/cli';

/**
 * iOS shell for the web app. `appId` is the App Store bundle identifier:
 * change it to one registered in your Apple Developer account before the
 * first upload (see docs/app-store.md).
 */
const config: CapacitorConfig = {
  appId: 'com.crapslab.app',
  appName: 'Craps Lab',
  webDir: 'dist',
  ios: {
    path: 'ios',
    contentInset: 'never',
    backgroundColor: '#0A120E',
    // No long-press link previews or rubber-band chrome on the table.
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#0A120E',
      showSpinner: false,
      launchFadeOutDuration: 250,
    },
    StatusBar: { style: 'DARK', overlaysWebView: true },
  },
};

export default config;
