/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, useColorScheme, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Device } from 'react-native-ble-plx';
import { BigButton } from '../../components/BigButton';
import { MissingRemote } from '../../components/MissingRemote';
import { useRemotes } from '../../store/remotes';
import {
  connectToTv,
  disconnectFromTv,
  watchDisconnect,
  sendKeyToDevice,
  forgetWriteTarget,
  KEY_CODES,
} from '../../lib/ble';
import { Colors, Sizes } from '../../theme';

// Accessibility-first remote: 6 giant buttons above the fold
// (Power, Vol +/-, Ch +/-, Mute). D-pad collapsed behind "More buttons"
// so the first screen is never overwhelming.

type Key = keyof typeof KEY_CODES;

// What happened to the last button press. It stays on screen until the next
// press: nothing here disappears on a timer, so a slow reader never misses it.
type LastPress = { labelKey: string; ok: boolean; times: number };

export default function RemoteScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const remote = useRemotes((s) => s.remotes.find((r) => r.id === id));
  const deviceId = remote?.deviceId;
  const [device, setDevice] = useState<Device | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [showMore, setShowMore] = useState(false);
  const [last, setLast] = useState<LastPress | null>(null);

  // Only the newest attempt may touch state: an older one can still resolve
  // after the screen has closed or a retry has started.
  const attempt = useRef(0);

  const connect = useCallback(async () => {
    if (!deviceId) return;
    const mine = ++attempt.current;
    setConnecting(true);
    let dev: Device | null = null;
    try {
      dev = await connectToTv(deviceId);
    } catch {
      dev = null;
    }
    if (attempt.current !== mine) return;
    setDevice(dev);
    setConnecting(false);
  }, [deviceId]);

  useEffect(() => {
    if (!device) return;
    // The TV can drop the link on its own (switched off, out of range).
    const sub = watchDisconnect(device.id, () => setDevice(null));
    return () => sub.remove();
  }, [device]);

  useEffect(() => {
    if (!deviceId) return;
    // Connect on open / remote change is intentional external-system sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void connect();
    return () => {
      // Leaving the screen: let go of the TV so the link does not sit open
      // draining the battery, and stop any attempt still in flight.
      attempt.current++;
      disconnectFromTv(deviceId);
    };
  }, [connect, deviceId]);

  const press = async (key: Key, labelKey: string) => {
    const failed = () => setLast({ labelKey, ok: false, times: 1 });
    if (!device) {
      // Say plainly that this press went nowhere, then try to get the link
      // back. The key is not replayed later: a Power press landing ten
      // seconds after it was tapped would be worse than pressing again.
      failed();
      if (!connecting) void connect();
      return;
    }
    try {
      await sendKeyToDevice(device, key);
    } catch {
      // Never report success for a key that did not land: someone who cannot
      // tell a broken app from a broken TV needs the failure stated plainly.
      forgetWriteTarget(device.id);
      setDevice(null);
      failed();
      return;
    }
    // Count repeats so pressing the same key again visibly changes the line
    // (and is announced again) instead of leaving identical text.
    setLast((prev) => ({
      labelKey,
      ok: true,
      times: prev && prev.ok && prev.labelKey === labelKey ? prev.times + 1 : 1,
    }));
  };

  if (!remote) return <MissingRemote />;

  const btn = (
    key: Key,
    labelKey: string,
    icon: string,
    variant: 'primary' | 'secondary' | 'danger' = 'primary'
  ) => (
    <BigButton
      key={key}
      label={t(labelKey as never)}
      accessibilityLabel={t(labelKey as never)}
      accessibilityHint={t('a11y.tap_hint')}
      icon={icon}
      variant={variant}
      onPress={() => press(key, labelKey)}
    />
  );

  const lastText = last
    ? last.ok
      ? `✓ ${t('remote.sent_key', { key: t(last.labelKey as never) })}${last.times > 1 ? ` ×${last.times}` : ''}`
      : `✗ ${t('remote.not_sent', { key: t(last.labelKey as never) })}`
    : '';

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.wrap}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        {remote.name}
      </Text>
      <Text style={[styles.sub, { color: c.text }]}>{remote.tvModel}</Text>

      {/* Always mounted so screen readers announce every change inside it. */}
      <View accessibilityLiveRegion="polite" style={styles.status}>
        {connecting ? (
          <View style={styles.row}>
            <ActivityIndicator size="large" color={c.text} />
            <Text style={[styles.statusText, { color: c.text }]}>{t('remote.connecting')}</Text>
          </View>
        ) : device ? (
          <Text style={[styles.statusText, { color: c.text }]}>● {t('setup.connected')}</Text>
        ) : null}
        {!!lastText && <Text style={[styles.statusText, { color: c.text }]}>{lastText}</Text>}
      </View>
      {!connecting && !device && (
        <BigButton
          variant="secondary"
          label={t('remote.disconnected')}
          accessibilityLabel={t('remote.disconnected')}
          icon="⚠️"
          onPress={connect}
        />
      )}

      {btn('POWER', 'remote.power', '⏻', 'danger')}
      <View style={styles.twoCol}>
        <View style={{ flex: 1, marginRight: 6 }}>{btn('VOL_UP', 'remote.vol_up', '🔊')}</View>
        <View style={{ flex: 1, marginLeft: 6 }}>{btn('VOL_DOWN', 'remote.vol_down', '🔉')}</View>
      </View>
      <View style={styles.twoCol}>
        <View style={{ flex: 1, marginRight: 6 }}>{btn('CH_UP', 'remote.ch_up', '▲')}</View>
        <View style={{ flex: 1, marginLeft: 6 }}>{btn('CH_DOWN', 'remote.ch_down', '▼')}</View>
      </View>
      {btn('MUTE', 'remote.mute', '🔇', 'secondary')}

      <BigButton
        variant="secondary"
        label={showMore ? t('remote.less') : t('remote.more')}
        accessibilityLabel={showMore ? t('remote.less') : t('remote.more')}
        icon={showMore ? '▲' : '▼'}
        onPress={() => setShowMore((v) => !v)}
      />

      {showMore && (
        <View>
          <View style={styles.dpad}>
            <View style={styles.dpadRow}>
              {btn('UP', 'remote.up', '▲', 'secondary')}
            </View>
            <View style={styles.twoCol}>
              <View style={{ flex: 1, marginRight: 6 }}>{btn('LEFT', 'remote.left', '◀', 'secondary')}</View>
              <View style={{ flex: 1, marginHorizontal: 6 }}>{btn('OK', 'remote.ok', '✓')}</View>
              <View style={{ flex: 1, marginLeft: 6 }}>{btn('RIGHT', 'remote.right', '▶', 'secondary')}</View>
            </View>
            <View style={styles.dpadRow}>
              {btn('DOWN', 'remote.down', '▼', 'secondary')}
            </View>
          </View>
          <View style={styles.twoCol}>
            <View style={{ flex: 1, marginRight: 6 }}>{btn('BACK', 'remote.back', '↩', 'secondary')}</View>
            <View style={{ flex: 1, marginLeft: 6 }}>{btn('HOME', 'remote.home', '⌂', 'secondary')}</View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40 },
  title: { fontSize: Sizes.fontHuge, fontWeight: '800' },
  sub: { fontSize: 20, marginBottom: 10 },
  status: { marginVertical: 4 },
  statusText: { fontSize: Sizes.fontBase, fontWeight: '700', lineHeight: 30, marginVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Sizes.gap },
  twoCol: { flexDirection: 'row' },
  dpad: { marginTop: 8 },
  dpadRow: {},
});
