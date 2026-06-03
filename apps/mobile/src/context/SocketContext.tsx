// "use client";

/**
 * MediScribe Mobile - Socket Context
 *
 * Provides shared socket connection and pairing state across the app.
 */

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/api';

interface EmitResponse {
  success: boolean;
  error?: string;
  roomId?: string;
  [key: string]: unknown;
}

interface SocketContextValue {
  isConnected: boolean;
  isPaired: boolean;
  isJoining: boolean;
  roomId: string | null;
  error: string | null;
  emit: (event: string, data: unknown) => Promise<EmitResponse>;
  on: (event: string, handler: (...args: unknown[]) => void) => () => void;
  joinRoom: (otp: string) => Promise<void>;
  disconnect: () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

interface SocketProviderProps {
  children: ReactNode;
}

export function SocketProvider({ children }: SocketProviderProps) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isPaired, setIsPaired] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize socket connection
  useEffect(() => {
    socketRef.current = io(API_CONFIG.baseUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    const socket = socketRef.current;

    socket.on('connect', () => {
      console.log('Socket connected:', socket.id);
      setIsConnected(true);
      setError(null);
    });

    socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      setIsConnected(false);
      // Reset pairing state on disconnect
      setIsPaired(false);
      setRoomId(null);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
      setError(err.message);
      setIsConnected(false);
    });

    // Listen for dashboard disconnect
    socket.on('device_disconnected', () => {
      console.log('Dashboard disconnected');
      setIsPaired(false);
      setRoomId(null);
      setError('Dashboard disconnected');
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Get device info for pairing
  const getDeviceInfo = useCallback(() => {
    return {
      platform: Platform.OS,
      model: Device.modelName,
      brand: Device.brand,
      osVersion: Platform.Version,
      deviceName: Device.deviceName,
    };
  }, []);

  // Emit with callback promise
  const emit = useCallback(
    (event: string, data: unknown): Promise<EmitResponse> => {
      return new Promise((resolve, reject) => {
        if (!socketRef.current?.connected) {
          reject(new Error('Socket not connected'));
          return;
        }

        socketRef.current.emit(event, data, (response: EmitResponse) => {
          if (response.success) {
            resolve(response);
          } else {
            reject(new Error(response.error || 'Unknown error'));
          }
        });
      });
    },
    []
  );

  // Subscribe to events
  const on = useCallback((event: string, handler: (...args: unknown[]) => void) => {
    socketRef.current?.on(event, handler);
    return () => {
      socketRef.current?.off(event, handler);
    };
  }, []);

  // Join room with OTP
  const joinRoom = useCallback(
    async (otp: string) => {
      if (!isConnected || isJoining) return;

      setIsJoining(true);
      setError(null);

      try {
        const response = await emit('join_room', {
          otp,
          deviceInfo: getDeviceInfo(),
        });

        setIsPaired(true);
        setRoomId(response.roomId as string);
        console.log('Successfully paired:', response.roomId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to join');
        setIsPaired(false);
        throw err;
      } finally {
        setIsJoining(false);
      }
    },
    [isConnected, isJoining, emit, getDeviceInfo]
  );

  // Disconnect and reset state
  const disconnect = useCallback(() => {
    if (roomId) {
      emit('leave_room', { roomId }).catch(console.error);
    }
    setIsPaired(false);
    setRoomId(null);
    setError(null);
  }, [roomId, emit]);

  const value: SocketContextValue = {
    isConnected,
    isPaired,
    isJoining,
    roomId,
    error,
    emit,
    on,
    joinRoom,
    disconnect,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocketContext() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
}

export default SocketContext;
