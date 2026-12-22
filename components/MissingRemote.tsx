/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BigButton } from './BigButton';
import { useRemotes } from '../store/remotes';
import { Colors, Sizes } from '../theme';

// Shown when a screen is opened for a remote that is not in the saved list
// (deleted, or an old link). Says so and offers the one way forward, instead
// of leaving someone on a blank screen.

export function MissingRemote() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const loaded = useRemotes((s) => s.loaded);

  // The saved list is still being read: not missing yet, so claim nothing.
  if (!loaded) return <View style={[styles.wrap, { backgroundColor: c.background }]} />;

  return (
    <View style={[styles.wrap, { backgroundColor: c.background }]}>
      <Text style={[styles.body, { color: c.text }]} accessibilityLiveRegion="polite">
        {t('remote.not_found')}
      </Text>
      <BigButton
        label={t('home.title')}
        accessibilityLabel={t('home.title')}
        icon="←"
        onPress={() => router.replace('/')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 20 },
  body: { fontSize: Sizes.fontBase, lineHeight: 30, marginBottom: 16 },
});
