/**
 * MediScribe Mobile - Entry Point
 *
 * Redirects to the pairing screen on app launch.
 */

import { Redirect } from 'expo-router';

export default function Index() {
  return <Redirect href="/pairing" />;
}
