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
import { useRemotes } from '../../store/remotes';
import { Colors, Sizes } from '../../theme';

// Step 3: name + save. Multiple remotes allowed ("Living room", "Bedroom").

export default function SaveScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const { model, brand, deviceId } = useLocalSearchParams<{
    model: string;
    brand: string;
    deviceId: string;
  }>();
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const addRemote = useRemotes((s) => s.addRemote);

  const save = async () => {
    if (saving.current) return; // a double tap must not save the TV twice
    saving.current = true;
    setFailed(false);
    try {
      const remote = await addRemote({
        name: name.trim() || String(model ?? '').trim() || t('remote.title'),
        tvModel: String(model ?? ''),
        brand: String(brand ?? ''),
        deviceId: String(deviceId ?? ''),
      });
      // Setup is finished: drop its screens so Back from the remote goes to
      // the list of remotes, not to step 2 of a setup that is already done.
      if (router.canDismiss()) router.dismissAll();
      router.push(`/remote/${remote.id}`);
    } catch {
      // Storage refused the write: say so rather than leave a dead button.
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
      <Text style={[styles.step, { color: c.text }]}>{t('setup.step3')}</Text>
      <Text style={[styles.label, { color: c.text }]}>{t('setup.name_label')}</Text>
      <BigInput
        placeholder={t('setup.name_placeholder')}
        value={name}
        onChangeText={setName}
        onSubmitEditing={save}
        accessibilityLabel={t('setup.name_label')}
        testID="remote-name-input"
      />
      <BigButton label={t('setup.save')} accessibilityLabel={t('setup.save')} icon="💾" onPress={save} />
      <Text style={[styles.error, { color: c.text }]} accessibilityLiveRegion="polite">
        {failed ? `⚠️ ${t('setup.save_failed')}` : ''}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40 },
  step: { fontSize: 20, fontWeight: '600', marginBottom: 8 },
  label: { fontSize: 26, fontWeight: '800', marginBottom: 12 },
  error: { fontSize: Sizes.fontBase, fontWeight: '700', lineHeight: 30, marginVertical: 8 },
});
