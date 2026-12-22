/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import '../i18n';
import { useRemotes } from '../store/remotes';

export default function Layout() {
  const { t } = useTranslation();
  const load = useRemotes((s) => s.load);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { fontSize: 24, fontWeight: '700' },
        // Large headers + no animations = faster on old phones
        animation: 'none',
      }}
    >
      <Stack.Screen name="index" options={{ title: t('app.title') }} />
      {/* The step number is in each screen's body; a short header never truncates. */}
      <Stack.Screen name="onboarding/model" options={{ title: t('home.add') }} />
      <Stack.Screen name="onboarding/connect" options={{ title: t('home.add') }} />
      <Stack.Screen name="onboarding/save" options={{ title: t('home.add') }} />
      <Stack.Screen name="remote/[id]" options={{ title: t('remote.title') }} />
      <Stack.Screen name="rename/[id]" options={{ title: t('home.rename') }} />
    </Stack>
  );
}
