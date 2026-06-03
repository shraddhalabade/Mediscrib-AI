import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { PairingScreen } from './src/screens/PairingScreen';

export default function App() {
  return (
    <>
      <StatusBar style="light" />
      <PairingScreen />
    </>
  );
}
