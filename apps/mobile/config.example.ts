/**
 * MediScribe Mobile App - API Configuration
 *
 * Connecting React Native Expo (on host) to Dockerized Backend
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Get the correct API base URL based on the environment
 *
 * The challenge: Expo runs on your host machine, while the API
 * runs inside Docker. "localhost" means different things to each.
 *
 * Solutions by platform:
 * - Android Emulator: Use 10.0.2.2 (special alias for host's localhost)
 * - iOS Simulator: Use localhost (shares network with host)
 * - Physical Device: Use your machine's local IP address
 */

const getApiBaseUrl = (): string => {
  // For development builds, detect the platform
  if (__DEV__) {
    // Get the host machine's IP from Expo debugger URL
    const debuggerHost = Constants.expoConfig?.hostUri?.split(':')[0];

    if (Platform.OS === 'android') {
      // Android Emulator: 10.0.2.2 maps to host's localhost
      return 'http://10.0.2.2:4000';
    }

    if (Platform.OS === 'ios') {
      // iOS Simulator: localhost works directly
      return 'http://localhost:4000';
    }

    // Physical device: use the machine's IP (from Expo's debugger)
    if (debuggerHost) {
      return `http://${debuggerHost}:4000`;
    }

    // Fallback: replace with your machine's local IP
    // Find it with: ipconfig (Windows) or ifconfig (Mac/Linux)
    return 'http://192.168.1.100:4000';
  }

  // Production URL
  return 'https://api.mediscribe.com';
};

export const API_CONFIG = {
  baseUrl: getApiBaseUrl(),
  aiEngineUrl: getApiBaseUrl().replace(':4000', ':8000'),
  timeout: 30000,
  endpoints: {
    health: '/health',
    status: '/api/v1/status',
    transcribe: '/api/v1/transcribe',
  },
};

export default API_CONFIG;
