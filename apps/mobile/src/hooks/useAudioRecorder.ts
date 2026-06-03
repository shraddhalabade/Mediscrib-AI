/**
 * MediScribe Mobile - Audio Recorder Hook
 *
 * Records audio in chunks using expo-av (compatible with Expo Go)
 * and streams standard audio files via Socket.io
 */

import { useCallback, useRef, useState, useEffect } from 'react';
import { Audio } from 'expo-av';

interface ChunkMetadata {
  chunkIndex: number;
  timestamp: number;
  duration: number;
  isSilent: boolean;
}

interface UseAudioRecorderProps {
  onChunk: (chunk: string, metadata: ChunkMetadata) => void;
  onSilenceDetected?: () => void;
  onError?: (error: Error) => void;
}

// Helper to reliably read a local URI as base64 without expo-file-system crashes
async function readBase64Safely(uri: string): Promise<string> {
  return new Promise(async (resolve, reject) => {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        // The result is in format: "data:audio/m4a;base64,AAAA..."
        const base64 = dataUrl.split(',')[1];
        resolve(base64 || '');
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      reject(err);
    }
  });
}

export function useAudioRecorder({
  onChunk,
  onSilenceDetected,
  onError,
}: UseAudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [metering, setMetering] = useState<number>(-160);
  const [duration, setDuration] = useState(0);

  const durationTimerRef = useRef<NodeJS.Timeout | null>(null);
  const chunkIndexRef = useRef(0);
  const isRecordingRef = useRef(false);
  const isPausedRef = useRef(false);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteringRef = useRef(-160);

  const requestPermissions = useCallback(async () => {
    try {
      const { granted } = await Audio.requestPermissionsAsync();
      if (!granted) {
        throw new Error('Microphone permission not granted');
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      return true;
    } catch (error) {
      onError?.(error as Error);
      return false;
    }
  }, [onError]);

  const recordChunk = async () => {
    if (!isRecordingRef.current) return;
    
    try {
      if (recordingRef.current) {
        await recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      
      recording.setOnRecordingStatusUpdate((status) => {
        if (status.metering !== undefined) {
          setMetering(status.metering);
          meteringRef.current = status.metering;
        }
      });

      // Let it record for 4 seconds for a chunk
      await new Promise((resolve) => setTimeout(resolve, 4000));
      
      if (!isRecordingRef.current || isPausedRef.current) {
        if (recordingRef.current) {
           await recordingRef.current.stopAndUnloadAsync().catch(() => {});
           recordingRef.current = null;
        }
        return;
      }

      // Stop this chunk and read it
      await recording.stopAndUnloadAsync().catch(() => {});
      const uri = recording.getURI();
      
      if (uri) {
        const base64Data = await readBase64Safely(uri);
        
        onChunk(base64Data, {
          chunkIndex: chunkIndexRef.current++,
          timestamp: Date.now(),
          duration: 4000,
          isSilent: meteringRef.current < -40,
        });
      }
      
      // Start next chunk
      if (isRecordingRef.current && !isPausedRef.current) {
        recordChunk();
      }
    } catch (error) {
      console.error('Recording chunk error:', error);
    }
  };

  const startRecording = useCallback(async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    isRecordingRef.current = true;
    isPausedRef.current = false;
    chunkIndexRef.current = 0;
    setIsRecording(true);
    setIsPaused(false);
    setDuration(0);

    if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    durationTimerRef.current = setInterval(() => {
      setDuration((d) => d + 1000);
    }, 1000);

    recordChunk();
  }, [requestPermissions]);

  const stopRecording = useCallback(async () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setIsPaused(false);
    setDuration(0);
    setMetering(-160);

    if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    
    if (recordingRef.current) {
      const rec = recordingRef.current;
      recordingRef.current = null;
      try {
        await rec.stopAndUnloadAsync();
        const uri = rec.getURI();
        if (uri) {
           const base64Data = await readBase64Safely(uri);
           onChunk(base64Data, {
              chunkIndex: chunkIndexRef.current++,
              timestamp: Date.now(),
              duration: 2000,
              isSilent: false,
           });
        }
      } catch (e) {
        console.error('Stop error', e);
      }
    }
  }, [onChunk]);

  const pauseRecording = useCallback(async () => {
    if (isRecording && !isPaused) {
      isPausedRef.current = true;
      setIsPaused(true);
      if (durationTimerRef.current) clearInterval(durationTimerRef.current);
      
      if (recordingRef.current) {
        await recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
    }
  }, [isRecording, isPaused]);

  const resumeRecording = useCallback(async () => {
    if (isPaused) {
      isPausedRef.current = false;
      setIsPaused(false);
      durationTimerRef.current = setInterval(() => {
        setDuration((d) => d + 1000);
      }, 1000);
      
      recordChunk();
    }
  }, [isPaused]);

  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      if (durationTimerRef.current) clearInterval(durationTimerRef.current);
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
      }
    };
  }, []);

  return {
    isRecording,
    isPaused,
    metering,
    duration,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
  };
}

export default useAudioRecorder;
