/**
 * MediScribe Mobile - Pairing Route
 *
 * Renders PairingScreen and handles navigation to recording on success.
 */

import { useEffect } from 'react';
import { router } from 'expo-router';
import { PairingScreen } from '../src/screens/PairingScreen';
import { useSocketContext } from '../src/context/SocketContext';

export default function PairingRoute() {
  const { isPaired } = useSocketContext();

  // Navigate to recording when paired
  useEffect(() => {
    if (isPaired) {
      router.replace('/recording');
    }
  }, [isPaired]);

  return <PairingScreen />;
}
