import { useRootNavigationState, Redirect } from 'expo-router';

export default function Index() {
  const rootNavigationState = useRootNavigationState();

  // Ensure the navigation system is ready before redirecting
  if (!rootNavigationState?.key) {
    return null; // Render nothing while navigation is initializing
  }

  // Redirect to splash screen first, which will then redirect to login
  return <Redirect href="/splash" />;
}

