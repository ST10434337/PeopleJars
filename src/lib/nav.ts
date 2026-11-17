import { router } from 'expo-router';

/** Go back, or home if this screen was opened directly and there is nothing to go back to. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
