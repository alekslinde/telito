/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import { useRef, useState } from 'react';
import { Text, ScrollView, StyleSheet, useColorScheme } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../components/BigButton';
import { BigInput } from '../../components/BigInput';
import { MissingRemote } from '../../components/MissingRemote';
import { useRemotes } from '../../store/remotes';
import { Colors, Sizes } from '../../theme';

// Rename a saved remote. Same shape as setup step 3 (one field, one button)
// so there is nothing new to learn.

export default function RenameScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const { id } = useLocalSearchParams<{ id: string }>();
  const remote = useRemotes((s) => s.remotes.find((r) => r.id === id));
  const rename = useRemotes((s) => s.rename);
  // null = untouched, so the field starts with the current name.
  const [typed, setTyped] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);

  if (!remote) return <MissingRemote />;

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    setFailed(false);
    try {
      // An empty field keeps the old name: a remote with no name could not
      // be told apart from the others on the home screen.
      const next = (typed ?? remote.name).trim();
      if (next && next !== remote.name) await rename(remote.id, next);
      router.back();
    } catch {
      setFailed(true);
      saving.current = false;
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.wrap}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.label, { color: c.text }]}>{t('setup.name_label')}</Text>
      <BigInput
        placeholder={t('setup.name_placeholder')}
        value={typed ?? remote.name}
        onChangeText={setTyped}
        onSubmitEditing={save}
        selectTextOnFocus
        accessibilityLabel={t('setup.name_label')}
        testID="remote-rename-input"
      />
      <BigButton label={t('setup.save')} accessibilityLabel={t('setup.save')} icon="💾" onPress={save} />
      <BigButton
        variant="secondary"
        label={t('setup.back')}
        accessibilityLabel={t('setup.back')}
        onPress={() => router.back()}
      />
      <Text style={[styles.error, { color: c.text }]} accessibilityLiveRegion="polite">
        {failed ? `⚠️ ${t('setup.save_failed')}` : ''}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40 },
  label: { fontSize: 26, fontWeight: '800', marginBottom: 12 },
  error: { fontSize: Sizes.fontBase, fontWeight: '700', lineHeight: 30, marginVertical: 8 },
});
