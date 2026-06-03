/**
 * MediScribe Mobile - Root Layout
 *
 * Sets up navigation and wraps app in SocketProvider.
 */

import { Stack } from 'expo-router';
import { SocketProvider } from '../src/context/SocketContext';

export default function RootLayout() {
  return (
    <SocketProvider>
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      />
    </SocketProvider>
  );
}
