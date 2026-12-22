/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Linking, useColorScheme, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Device } from 'react-native-ble-plx';
import { BigButton } from '../../components/BigButton';
import { BleProblem, bleProblemFromError, connectToTv, getBleManager, prepareBle } from '../../lib/ble';
import { Colors, Sizes } from '../../theme';

// Step 2: BLE scan + connect. Filters for TV-like names, 12s timeout
// (battery-friendly on old phones), one-tap connect.

// Hoisted: avoid recompiling per device during scan sorting.
const TV_NAME_RE = /tv|samsung|lg|sony|bravia|philips|tcl|fire/i;

const nameOf = (d: Device) => d.name || d.localName || d.id;

// Each problem gets its own sentence: "No TV found" is the wrong thing to
// tell someone whose Bluetooth is simply switched off.
const PROBLEM_KEYS = {
  bluetooth_off: 'setup.bluetooth_off',
  permission_denied: 'setup.permission_denied',
  location_off: 'setup.location_off',
  unsupported: 'setup.unsupported',
} as const satisfies Record<BleProblem, string>;

export default function ConnectScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const { model, brand } = useLocalSearchParams<{ model: string; brand: string }>();

  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [connecting, setConnecting] = useState<Device | null>(null);
  const [connectedId, setConnectedId] = useState<string | null>(null);
  const [problem, setProblem] = useState<BleProblem | null>(null);
  const [failedName, setFailedName] = useState('');

  const scanTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  const stopScan = useCallback(() => {
    if (scanTimeout.current) {
      clearTimeout(scanTimeout.current);
      scanTimeout.current = null;
    }
    try {
      getBleManager().stopDeviceScan();
    } catch {
      // Nothing was scanning.
    }
  }, []);

  const scan = async () => {
    setProblem(null);
    setFailedName('');
    setDevices([]);
    const blocked = await prepareBle();
    if (!mounted.current) return;
    if (blocked) {
      setProblem(blocked);
      return;
    }
    stopScan();
    setScanning(true);
    const found = new Map<string, Device>();
    const manager = getBleManager();
    manager.startDeviceScan(null, { allowDuplicates: false }, (err, dev) => {
      if (err) {
        stopScan();
        setScanning(false);
        // Not one of the known blockers: the empty list says "No TV found".
        setProblem(bleProblemFromError(err));
        return;
      }
      if (dev && (dev.name || dev.localName)) {
        // Prefer TV-like names; still show everything so the user sees *something* rather than an empty list.
        if (!found.has(dev.id)) {
          found.set(dev.id, dev);
          const tvFirst = [...found.values()].sort((a, b) => {
            const at = TV_NAME_RE.test(a.name || '');
            const bt = TV_NAME_RE.test(b.name || '');
            return Number(bt) - Number(at);
          });
          setDevices(tvFirst.slice(0, 8));
        }
      }
    });
    // 12s scan then stop — saves battery on old devices.
    scanTimeout.current = setTimeout(() => {
      scanTimeout.current = null;
      manager.stopDeviceScan();
      setScanning(false);
    }, 12000);
  };

  useEffect(() => {
    mounted.current = true;
    // Effect callbacks must be synchronous: returning a promise would make the
    // cleanup unreachable and leave the scan running after unmount.
    // Initial BLE scan on mount is intentional external-system sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void scan();
    return () => {
      mounted.current = false;
      stopScan();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async (dev: Device) => {
    if (connecting) return; // a second tap must not start a second attempt
    stopScan();
    setScanning(false);
    setProblem(null);
    setFailedName('');
    setConnecting(dev);
    try {
      const connected = await connectToTv(dev.id);
      if (mounted.current) setConnectedId(connected.id);
    } catch (err) {
      if (!mounted.current) return;
      const known = bleProblemFromError(err);
      if (known) setProblem(known);
      else setFailedName(nameOf(dev));
    } finally {
      if (mounted.current) setConnecting(null);
    }
  };

  // One sentence describing where things stand, most specific first.
  const status = connectedId
    ? `✅ ${t('setup.connected')}`
    : connecting
      ? t('setup.connecting', { name: nameOf(connecting) })
      : problem
        ? t(PROBLEM_KEYS[problem])
        : failedName
          ? t('setup.connect_failed', { name: failedName })
          : scanning
            ? t('setup.scanning')
            : devices.length === 0
              ? t('setup.no_devices')
              : t('setup.pick_device');

  return (
    <View style={[styles.wrap, { backgroundColor: c.background }]}>
      <Text style={[styles.step, { color: c.text }]}>{t('setup.step2')}</Text>
      {/* Always mounted so screen readers announce every change inside it. */}
      <View style={styles.row} accessibilityLiveRegion="polite">
        {(scanning || !!connecting) && <ActivityIndicator size="large" color={c.text} />}
        <Text style={[connectedId ? styles.ok : styles.body, styles.statusText, { color: c.text }]}>{status}</Text>
      </View>
      {connectedId ? (
        <BigButton
          label={t('setup.continue')}
          accessibilityLabel={t('setup.continue')}
          icon="→"
          onPress={() =>
            router.push({
              pathname: '/onboarding/save',
              params: { model: String(model), brand: String(brand), deviceId: connectedId },
            })
          }
        />
      ) : connecting ? null : (
        <FlatList
          data={devices}
          keyExtractor={(d) => d.id}
          renderItem={({ item }) => (
            <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
              <Text style={[styles.name, { color: c.text }]}>{nameOf(item)}</Text>
              <BigButton
                label={t('setup.connect')}
                accessibilityLabel={`${t('setup.connect')}: ${nameOf(item)}`}
                icon="🔗"
                onPress={() => connect(item)}
              />
            </View>
          )}
          ListFooterComponent={
            !scanning ? (
              <View>
                {problem === 'permission_denied' && (
                  <BigButton
                    label={t('setup.open_settings')}
                    accessibilityLabel={t('setup.open_settings')}
                    icon="⚙️"
                    onPress={() => {
                      Linking.openSettings().catch(() => {});
                    }}
                  />
                )}
                <BigButton
                  variant="secondary"
                  label={t('setup.scan')}
                  accessibilityLabel={t('setup.scan')}
                  icon="↻"
                  onPress={scan}
                />
              </View>
            ) : undefined
          }
        />
      )}
      <BigButton variant="secondary" label={t('setup.back')} accessibilityLabel={t('setup.back')} onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 20 },
  step: { fontSize: 20, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: Sizes.fontBase, lineHeight: 30, marginVertical: 8 },
  statusText: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Sizes.gap },
  card: { borderWidth: 2, borderRadius: Sizes.radius, padding: 14, marginVertical: 6 },
  name: { fontSize: 24, fontWeight: '700', marginBottom: 6 },
  ok: { fontSize: 28, fontWeight: '800', marginVertical: 12 },
});
