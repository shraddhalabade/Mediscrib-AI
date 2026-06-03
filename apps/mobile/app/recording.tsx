/**
 * MediScribe Mobile - Recording Route
 *
 * Renders RecordingScreen with guard - redirects to pairing if not paired.
 */

import { useEffect } from 'react';
import { router } from 'expo-router';
import { RecordingScreen } from '../src/screens/RecordingScreen';
import { useSocketContext } from '../src/context/SocketContext';

export default function RecordingRoute() {
  const { isPaired, roomId, disconnect } = useSocketContext();

  // Guard: redirect to pairing if not paired
  useEffect(() => {
    if (!isPaired) {
      router.replace('/pairing');
    }
  }, [isPaired]);

  // Handle disconnect - navigate back to pairing
  const handleDisconnect = () => {
    disconnect();
    router.replace('/pairing');
  };

  // Don't render if not paired (will redirect)
  if (!isPaired || !roomId) {
    return null;
  }

  return <RecordingScreen roomId={roomId} onDisconnect={handleDisconnect} />;
}
