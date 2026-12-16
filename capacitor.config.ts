import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tradigost.grooveon',
  appName: 'GrooveOn',
  webDir: 'dist',
  backgroundColor: '#121212',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#121212',
      overlaysWebView: false,
    },
    SplashScreen: {
      backgroundColor: '#121212',
      launchAutoHide: false,
      showSpinner: false,
    },
  },
};

export default config;
