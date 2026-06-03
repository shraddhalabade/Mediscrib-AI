/**
 * MediScribe Mobile - API Configuration
 *
 * Physical device setup:
 * ----------------------
 * When testing on a real device (not emulator/simulator), the device must reach
 * your computer's LAN IP — "localhost" won't work.
 *
 * Option 1 (recommended): Set API_OVERRIDE_URL in a .env file at the app root:
 *   API_OVERRIDE_URL=http://192.168.1.X:4000
 *   Then rebuild / restart Expo.
 *
 * Option 2: The app auto-detects the Expo debugger host via
 *   Constants.expoConfig.hostUri and uses it as the server IP.
 *   This works when the device and computer are on the same Wi-Fi network.
 *
 * Option 3: Manually change the fallback IP below.
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_OVERRIDE_URL = process.env.API_OVERRIDE_URL || '';

const getApiBaseUrl = (): string => {
  // Explicit override wins (physical device testing)
  if (API_OVERRIDE_URL) {
    return API_OVERRIDE_URL;
  }

  if (__DEV__) {
    // Prefer the Expo host URI for auto-detection (works on physical devices
    // when on the same Wi-Fi as the dev machine)
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      const host = hostUri.split(':')[0];
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return `http://${host}:4000`;
      }
    }

    if (Platform.OS === 'android') {
      // Android Emulator: 10.0.2.2 maps to host machine localhost
      return 'http://10.0.2.2:4000';
    }

    if (Platform.OS === 'ios') {
      // iOS Simulator: localhost reaches host machine
      return 'http://localhost:4000';
    }

    // Physical device fallback — change this to your machine's LAN IP
    return 'http://192.168.1.100:4000';
  }

  // Production
  return 'https://api.mediscribe.com';
};

export const API_CONFIG = {
  baseUrl: getApiBaseUrl(),
  dashboardUrl: getApiBaseUrl().replace(':4000', ':3000'),
  timeout: 30000,
};

export default API_CONFIG;
