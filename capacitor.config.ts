import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mickanic.app',
  appName: 'Mickanic',
  webDir: 'dist',
  server: {
    url: 'https://mickanic.ca',
    allowNavigation: ['mickanic.ca', '*.mickanic.ca']
  }
};

export default config;
