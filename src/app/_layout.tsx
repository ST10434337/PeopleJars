import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { SecretFound } from '@/components/secrets/SecretFound';
import { checkLeftoverParties } from '@/lib/party/session';
import { StoreProvider, useData } from '@/lib/store';
import { colors } from '@/lib/theme';

const screenOptions = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.ink,
  headerTitleStyle: { fontWeight: '800' as const },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal' as const,
  contentStyle: { backgroundColor: colors.bg },
};

function Screens() {
  const { loaded } = useData();
  // Made once, so new notes or settings never re-render the navigator itself.
  const stack = useMemo(
    () => (
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="entry/[id]" options={{ title: 'Edit note' }} />
        <Stack.Screen name="people" options={{ title: 'People' }} />
        <Stack.Screen name="person/[id]" options={{ title: 'Profile' }} />
        <Stack.Screen name="import" options={{ title: 'Import notes' }} />
        <Stack.Screen name="share/send" options={{ title: 'Share with a friend' }} />
        <Stack.Screen name="share/receive" options={{ title: 'Get from a friend' }} />
        <Stack.Screen name="settings/friends" options={{ title: 'Friends’ phones' }} />
        <Stack.Screen name="party/join" options={{ title: 'Join a party' }} />
        <Stack.Screen name="party/lobby" options={{ title: 'Lobby' }} />
        <Stack.Screen name="party/add" options={{ title: 'Add notes' }} />
        <Stack.Screen name="party/play" options={{ title: 'Jar Party' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings/me" options={{ title: 'This is me' }} />
        <Stack.Screen name="settings/passcode" options={{ title: 'Passcode lock' }} />
        <Stack.Screen name="settings/jars" options={{ title: 'Jars' }} />
        <Stack.Screen name="settings/hidden" options={{ title: 'Who’s in the jars' }} />
        <Stack.Screen name="settings/backup" options={{ title: 'Export and backup' }} />
        <Stack.Screen name="secrets" options={{ title: 'Secret cabinet' }} />
        <Stack.Screen name="settings/reading" options={{ title: 'Reading notes' }} />
        <Stack.Screen name="settings/duplicates" options={{ title: 'Find duplicates' }} />
        <Stack.Screen name="note/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="picture/[id]" options={{ title: 'Share as a picture' }} />
      </Stack>
    ),
    [],
  );
  // Nothing may be saved before the stored jar has been read, so wait for it.
  if (!loaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <>
      {stack}
      <SecretFound />
    </>
  );
}

export default function RootLayout() {
  // A party left behind when the app closed: offer to resume (within 30 minutes) or delete it.
  useEffect(() => {
    checkLeftoverParties().catch(() => {});
  }, []);
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Screens />
    </StoreProvider>
  );
}
