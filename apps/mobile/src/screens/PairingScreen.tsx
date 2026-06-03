import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Device from 'expo-device';
import { useSocket } from '../hooks/useSocket';
import { OTPInput } from '../components/OTPInput';
import { API_CONFIG } from '../config/api';

// Optional context import - will be used when available
let useSocketContext: (() => {
  isConnected: boolean;
  isPaired: boolean;
  isJoining: boolean;
  roomId: string | null;
  error: string | null;
  joinRoom: (otp: string) => Promise<void>;
}) | null = null;

try {
  const context = require('../context/SocketContext');
  useSocketContext = context.useSocketContext;
} catch {
  // Context not available, will use local state
}

interface PairingScreenProps {
  useContext?: boolean;
}

/**
 * Pairing Screen
 *
 * Allows user to enter 6-digit OTP to pair with web dashboard.
 * Features:
 * - Animated connected dot
 * - Tap to dismiss error
 * - Server URL shown for debugging
 * - "Navigate to Recording tab" instruction when paired
 */
export function PairingScreen({ useContext = true }: PairingScreenProps) {
  const localSocket = useSocket();

  let contextSocket: ReturnType<NonNullable<typeof useSocketContext>> | null = null;
  try {
    if (useContext && useSocketContext) {
      contextSocket = useSocketContext();
    }
  } catch {
    // Not wrapped in provider, fall back to local
  }

  const usingContext = contextSocket !== null;

  const isConnected = usingContext ? contextSocket!.isConnected : localSocket.isConnected;
  const socketError = usingContext ? contextSocket!.error : localSocket.error;
  const emit = localSocket.emit;
  const on = localSocket.on;

  const [localIsPaired, setLocalIsPaired] = useState(false);
  const [localIsJoining, setLocalIsJoining] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [otpHasError, setOtpHasError] = useState(false);

  const isPaired = usingContext ? contextSocket!.isPaired : localIsPaired;
  const isJoining = usingContext ? contextSocket!.isJoining : localIsJoining;
  const error = usingContext ? contextSocket!.error : localError;

  // Pulsing animation for connected dot
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!isPaired) return;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.5, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isPaired, pulseAnim]);

  const getDeviceInfo = useCallback(() => {
    return {
      platform: Platform.OS,
      model: Device.modelName,
      brand: Device.brand,
      osVersion: String(Platform.Version),
      deviceName: Device.deviceName,
    };
  }, []);

  const handleOTPComplete = useCallback(
    async (otp: string) => {
      if (!isConnected || isJoining) return;
      setOtpHasError(false);

      if (usingContext && contextSocket) {
        try {
          await contextSocket.joinRoom(otp);
        } catch {
          setOtpHasError(true);
        }
      } else {
        setLocalIsJoining(true);
        setLocalError(null);

        try {
          const response = await emit('join_room', {
            otp,
            deviceInfo: getDeviceInfo(),
          });
          setLocalIsPaired(true);
          console.log('Successfully paired:', response.roomId);
        } catch (err) {
          setLocalError(err instanceof Error ? err.message : 'Failed to join');
          setLocalIsPaired(false);
          setOtpHasError(true);
        } finally {
          setLocalIsJoining(false);
        }
      }
    },
    [isConnected, isJoining, usingContext, contextSocket, emit, getDeviceInfo]
  );

  const dismissError = useCallback(() => {
    setLocalError(null);
    setOtpHasError(false);
  }, []);

  // Listen for disconnect (standalone mode)
  useEffect(() => {
    if (usingContext) return;
    if (!isConnected) return;

    const unsubscribe = on('device_disconnected', () => {
      setLocalIsPaired(false);
      setLocalError('Dashboard disconnected');
    });

    return unsubscribe;
  }, [usingContext, isConnected, on]);

  useEffect(() => {
    if (usingContext) return;
    if (!isConnected && localIsPaired) {
      setLocalIsPaired(false);
    }
  }, [usingContext, isConnected, localIsPaired]);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.logo}>MediScribe</Text>
        <Text style={styles.subtitle}>Mobile Companion</Text>
      </View>

      {/* Connection Status */}
      <View style={styles.statusBar}>
        <View style={[styles.statusDot, { backgroundColor: isConnected ? '#22c55e' : '#ef4444' }]} />
        <Text style={styles.statusText}>
          {isConnected ? 'Server Connected' : 'Connecting...'}
        </Text>
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        {/* Paired State */}
        {isPaired && (
          <View style={styles.pairedContainer}>
            <View style={styles.connectedIndicator}>
              <Animated.View
                style={[styles.connectedDot, { transform: [{ scale: pulseAnim }] }]}
              />
              <Text style={styles.connectedText}>Connected</Text>
            </View>
            <Text style={styles.pairedMessage}>Paired with dashboard</Text>
            <View style={styles.readyBox}>
              <Text style={styles.readyText}>Navigate to the Recording tab to start</Text>
            </View>
          </View>
        )}

        {/* OTP Input (when not paired) */}
        {!isPaired && (
          <View style={styles.otpContainer}>
            <Text style={styles.instructions}>
              Enter the 6-digit code from{'\n'}your web dashboard
            </Text>

            <View style={styles.otpWrapper}>
              <OTPInput
                length={6}
                onComplete={handleOTPComplete}
                disabled={isJoining || !isConnected}
                hasError={otpHasError}
              />
            </View>

            {isJoining && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#3b82f6" />
                <Text style={styles.loadingText}>Connecting...</Text>
              </View>
            )}

            {/* Error Display — tap to dismiss */}
            {(error || socketError) && (
              <TouchableOpacity onPress={dismissError} activeOpacity={0.7}>
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error || socketError}</Text>
                  <Text style={styles.errorDismiss}>Tap to dismiss</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Footer — shows server URL for debugging on physical device */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Make sure your dashboard is open and showing the pairing code
        </Text>
        <Text style={styles.serverUrl}>{API_CONFIG.dashboardUrl}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  header: {
    backgroundColor: '#1f2937',
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  logo: {
    fontSize: 28,
    fontWeight: '700',
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 14,
    color: '#9ca3af',
    marginTop: 4,
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  statusText: {
    fontSize: 14,
    color: '#6b7280',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  pairedContainer: {
    backgroundColor: '#f0fdf4',
    borderWidth: 2,
    borderColor: '#22c55e',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 12,
  },
  connectedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  connectedDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#22c55e',
    marginRight: 12,
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 4,
  },
  connectedText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#16a34a',
  },
  pairedMessage: {
    fontSize: 16,
    color: '#15803d',
  },
  readyBox: {
    backgroundColor: '#dcfce7',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginTop: 8,
  },
  readyText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#166534',
    textAlign: 'center',
  },
  otpContainer: {
    alignItems: 'center',
  },
  instructions: {
    fontSize: 18,
    color: '#374151',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 26,
  },
  otpWrapper: {
    marginBottom: 24,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  loadingText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#6b7280',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  errorText: {
    color: '#dc2626',
    textAlign: 'center',
    fontSize: 14,
  },
  errorDismiss: {
    color: '#9ca3af',
    fontSize: 12,
    fontStyle: 'italic',
  },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    alignItems: 'center',
    gap: 4,
  },
  footerText: {
    fontSize: 13,
    color: '#9ca3af',
    textAlign: 'center',
    lineHeight: 18,
  },
  serverUrl: {
    fontSize: 11,
    color: '#d1d5db',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});

export default PairingScreen;
