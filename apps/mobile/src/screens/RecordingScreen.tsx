/**
 * MediScribe Mobile - Recording Screen
 *
 * Main recording interface with:
 * - Stable animated waveform driven by volumeLevel
 * - Scrollable transcript that accumulates
 * - Chunks Sent pill badge
 * - Recording indicator pulse animation
 * - Paused banner
 * - transcription_error listener
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ScrollView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSocket } from '../hooks/useSocket';
import { useAudioRecorder } from '../hooks/useAudioRecorder';

let useSocketContext: (() => {
  isConnected: boolean;
  roomId: string | null;
  emit: (event: string, data: unknown) => Promise<{ success: boolean; error?: string; [key: string]: unknown }>;
  on: (event: string, handler: (...args: unknown[]) => void) => () => void;
  disconnect: () => void;
}) | null = null;

try {
  const context = require('../context/SocketContext');
  useSocketContext = context.useSocketContext;
} catch {
  // Context not available
}

// Number of waveform bars
const WAVEFORM_BARS = 20;

interface RecordingScreenProps {
  roomId?: string;
  onDisconnect?: () => void;
}

export function RecordingScreen({ roomId: propRoomId, onDisconnect: propOnDisconnect }: RecordingScreenProps) {
  const localSocket = useSocket();

  let contextSocket: ReturnType<NonNullable<typeof useSocketContext>> | null = null;
  try {
    if (useSocketContext) {
      contextSocket = useSocketContext();
    }
  } catch {
    // Not wrapped in provider
  }

  const usingContext = contextSocket !== null;
  const isConnected = usingContext ? contextSocket!.isConnected : localSocket.isConnected;
  const emit = usingContext ? contextSocket!.emit : localSocket.emit;
  const on = usingContext ? contextSocket!.on : localSocket.on;
  const roomId = propRoomId ?? (usingContext ? contextSocket!.roomId : null);

  const onDisconnect = propOnDisconnect ?? (() => {
    if (usingContext && contextSocket) contextSocket.disconnect();
  });

  const [transcript, setTranscript] = useState<string>('');
  const [chunksSent, setChunksSent] = useState(0);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  const transcriptScrollRef = useRef<ScrollView>(null);

  // Stable Animated.Value array for waveform bars
  const barAnims = useRef(
    Array.from({ length: WAVEFORM_BARS }, () => new Animated.Value(4))
  ).current;

  // Recording indicator pulse animation
  const recordingDotOpacity = useRef(new Animated.Value(1)).current;

  // Handle audio chunk — send to server
  const handleAudioChunk = useCallback(
    (base64Data: string, metadata: { chunkIndex: number; timestamp: number; duration: number; isSilent: boolean }) => {
      if (!isConnected) return;

      emit('audio_stream', {
        roomId,
        chunk: base64Data,
        chunkIndex: metadata.chunkIndex,
        timestamp: metadata.timestamp,
        duration: metadata.duration,
        isSilent: metadata.isSilent,
        format: 'wav',
        sampleRate: 16000,
      }).catch(console.error);

      setChunksSent((prev) => prev + 1);
    },
    [isConnected, emit, roomId]
  );

  const handleSilenceDetected = useCallback(() => {
    emit('silence_detected', { roomId, timestamp: Date.now() }).catch(console.error);
  }, [emit, roomId]);

  const handleRecordingError = useCallback((error: Error) => {
    console.error('Recording error:', error);
  }, []);

  const {
    isRecording,
    isPaused,
    metering,
    duration,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
  } = useAudioRecorder({
    onChunk: handleAudioChunk,
    onSilenceDetected: handleSilenceDetected,
    onError: handleRecordingError,
  });

  // Volume level 0–1
  const volumeLevel = Math.max(0, Math.min(1, (metering + 60) / 60));

  // Animate waveform bars based on volumeLevel
  useEffect(() => {
    if (!isRecording || isPaused) {
      // Reset bars to flat
      barAnims.forEach((anim) => {
        Animated.spring(anim, { toValue: 4, useNativeDriver: false }).start();
      });
      return;
    }

    const animations = barAnims.map((anim, i) => {
      // Each bar gets a slightly different target height for variety
      const phase = Math.sin((i / WAVEFORM_BARS) * Math.PI);
      const target = Math.max(4, volumeLevel * 60 * (0.4 + phase * 0.6));
      return Animated.spring(anim, {
        toValue: target,
        useNativeDriver: false,
        speed: 30,
        bounciness: 2,
      });
    });

    Animated.parallel(animations).start();
  }, [volumeLevel, isRecording, isPaused, barAnims]);

  // Animate recording indicator dot
  useEffect(() => {
    if (isRecording && !isPaused) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(recordingDotOpacity, { toValue: 0.2, duration: 600, useNativeDriver: true }),
          Animated.timing(recordingDotOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      recordingDotOpacity.setValue(1);
    }
  }, [isRecording, isPaused, recordingDotOpacity]);

  // Listen for transcription updates — accumulate
  useEffect(() => {
    if (!isConnected) return;

    const unsubscribe = on('transcription_update', (data: { transcript?: string }) => {
      if (data.transcript) {
        setTranscript((prev) => (prev ? prev + '\n' + data.transcript : data.transcript!));
        // Auto-scroll to bottom
        setTimeout(() => {
          transcriptScrollRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    });

    return unsubscribe;
  }, [isConnected, on]);

  // Listen for transcription errors
  useEffect(() => {
    if (!isConnected) return;

    const unsubscribe = on('transcription_error', (data: { error?: string }) => {
      setTranscriptionError(data.error || 'Transcription failed');
      setTimeout(() => setTranscriptionError(null), 5000);
    });

    return unsubscribe;
  }, [isConnected, on]);

  const formatDuration = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.connectionStatus}>
          <View style={[styles.statusDot, { backgroundColor: isConnected ? '#22c55e' : '#ef4444' }]} />
          <Text style={styles.statusText}>{isConnected ? 'Connected' : 'Disconnected'}</Text>
        </View>
        <TouchableOpacity onPress={onDisconnect} style={styles.disconnectButton}>
          <Text style={styles.disconnectText}>End Session</Text>
        </TouchableOpacity>
      </View>

      {/* Transcription Error Banner */}
      {transcriptionError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{transcriptionError}</Text>
        </View>
      )}

      {/* Recording Status */}
      <View style={styles.recordingSection}>
        <Text style={styles.durationText}>{formatDuration(duration)}</Text>

        {/* Audio Level Bar */}
        <View style={styles.levelContainer}>
          <View style={styles.levelBarBackground}>
            <View
              style={[
                styles.levelBarFill,
                { width: `${volumeLevel * 100}%` },
                isRecording && !isPaused ? styles.levelBarActive : null,
              ]}
            />
          </View>
          <Text style={styles.levelText}>{Math.round(metering)} dB</Text>
        </View>


      </View>

      {/* Waveform Visualization — stable animated bars */}
      <View style={styles.waveformContainer}>
        {barAnims.map((anim, i) => (
          <Animated.View
            key={i}
            style={[styles.waveformBar, { height: anim }]}
          />
        ))}
      </View>

      {/* Paused Banner */}
      {isPaused && (
        <View style={styles.pausedBanner}>
          <Text style={styles.pausedBannerText}>⏸ Recording Paused</Text>
        </View>
      )}

      {/* Controls */}
      <View style={styles.controls}>
        {!isRecording ? (
          <TouchableOpacity
            style={[styles.recordButton, styles.recordButtonStart]}
            onPress={startRecording}
          >
            <View style={styles.recordIcon} />
            <Text style={styles.recordButtonText}>Start Recording</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.recordingControls}>
            <TouchableOpacity
              style={[styles.controlButton, styles.pauseButton]}
              onPress={isPaused ? resumeRecording : pauseRecording}
            >
              <Text style={styles.controlButtonText}>{isPaused ? 'Resume' : 'Pause'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.controlButton, styles.stopButton]}
              onPress={stopRecording}
            >
              <View style={styles.stopIcon} />
              <Text style={styles.controlButtonText}>Stop</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Scrollable Transcript Preview */}
      <View style={styles.transcriptSection}>
        <Text style={styles.transcriptLabel}>Live Transcript</Text>
        <ScrollView
          ref={transcriptScrollRef}
          style={styles.transcriptBox}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.transcriptText}>
            {transcript || 'Transcript will appear here...'}
          </Text>
        </ScrollView>
      </View>

      {/* Recording indicator */}
      {isRecording && !isPaused && (
        <View style={styles.recordingIndicator}>
          <Animated.View style={[styles.recordingDot, { opacity: recordingDotOpacity }]} />
          <Text style={styles.recordingLabel}>Recording</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    color: '#9ca3af',
    fontSize: 14,
  },
  disconnectButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#dc2626',
    borderRadius: 6,
  },
  disconnectText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: '#7f1d1d',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#dc2626',
  },
  errorBannerText: {
    color: '#fecaca',
    fontSize: 13,
    textAlign: 'center',
  },
  recordingSection: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  durationText: {
    fontSize: 56,
    fontWeight: '200',
    color: '#ffffff',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  levelContainer: {
    width: '80%',
    marginTop: 20,
    alignItems: 'center',
  },
  levelBarBackground: {
    width: '100%',
    height: 8,
    backgroundColor: '#374151',
    borderRadius: 4,
    overflow: 'hidden',
  },
  levelBarFill: {
    height: '100%',
    backgroundColor: '#6b7280',
    borderRadius: 4,
  },
  levelBarActive: {
    backgroundColor: '#22c55e',
  },
  levelText: {
    marginTop: 8,
    color: '#6b7280',
    fontSize: 12,
  },
  chunksBadge: {
    marginTop: 12,
    backgroundColor: '#1f2937',
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 20,
  },
  chunksBadgeText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '500',
  },
  waveformContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 80,
    gap: 4,
    paddingHorizontal: 20,
  },
  waveformBar: {
    width: 4,
    backgroundColor: '#3b82f6',
    borderRadius: 2,
  },
  pausedBanner: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: '#422006',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  pausedBannerText: {
    color: '#fbbf24',
    fontSize: 15,
    fontWeight: '600',
  },
  controls: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  recordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 40,
    gap: 12,
  },
  recordButtonStart: {
    backgroundColor: '#dc2626',
  },
  recordIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  recordButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  recordingControls: {
    flexDirection: 'row',
    gap: 16,
  },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 30,
    gap: 8,
  },
  pauseButton: {
    backgroundColor: '#f59e0b',
  },
  stopButton: {
    backgroundColor: '#6b7280',
  },
  stopIcon: {
    width: 14,
    height: 14,
    backgroundColor: '#ffffff',
    borderRadius: 2,
  },
  controlButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  transcriptSection: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 20,
    minHeight: 100,
  },
  transcriptLabel: {
    color: '#9ca3af',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  transcriptBox: {
    flex: 1,
    backgroundColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
  },
  transcriptText: {
    color: '#e5e7eb',
    fontSize: 14,
    lineHeight: 22,
  },
  recordingIndicator: {
    position: 'absolute',
    top: 80,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ffffff',
    marginRight: 6,
  },
  recordingLabel: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
});

export default RecordingScreen;
