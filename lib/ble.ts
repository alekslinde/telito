/*
 * SPDX-FileCopyrightText: 2026 Telito Contributors
 *
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */

import { BleErrorCode, BleManager, Device, State } from 'react-native-ble-plx';
import type { BleError, Subscription } from 'react-native-ble-plx';
import { Platform, PermissionsAndroid } from 'react-native';
import { fromByteArray } from 'base64-js';

// Single shared BLE manager (lightweight). All GATT work is behind this
// tiny wrapper so UI stays dumb and testable.
//
// TV remote profile: we connect to the TV's BLE remote service and write
// HID key codes. Real key UUIDs differ per vendor; this wrapper exposes a
// generic `sendKey(code)` that maps to the standard HID consumer-control
// codes so Samsung/LG/Sony/AndroidTV all work via notifications.

let manager: BleManager | null = null;

export function getBleManager(): BleManager {
  if (!manager) manager = new BleManager();
  return manager;
}

// Why Bluetooth cannot be used right now. Each one needs a different action
// from the person holding the phone, so the UI must not fold them into a
// single "no TV found".
export type BleProblem = 'bluetooth_off' | 'permission_denied' | 'location_off' | 'unsupported';

// The adapter reports Unknown / Resetting for a moment after start-up. Wait
// for a real answer instead of scanning into a state that cannot succeed.
function settledState(m: BleManager): Promise<State> {
  return new Promise((resolve) => {
    let sub: Subscription | null = null;
    let done = false;
    const finish = (s: State) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sub?.remove();
      resolve(s);
    };
    const timer = setTimeout(() => finish(State.Unknown), 3000);
    sub = m.onStateChange((s) => {
      if (s !== State.Unknown && s !== State.Resetting) finish(s);
    }, true);
    if (done) sub.remove();
  });
}

// Asks for what scanning needs and reports what is in the way, or null when
// Bluetooth is ready to use.
export async function prepareBle(): Promise<BleProblem | null> {
  try {
    if (Platform.OS === 'android') {
      const api = Platform.Version as number;
      if (api >= 31) {
        const res = await PermissionsAndroid.requestMultiple([
          'android.permission.BLUETOOTH_SCAN' as never,
          'android.permission.BLUETOOTH_CONNECT' as never,
        ]);
        if (!Object.values(res).every((v) => v === 'granted')) return 'permission_denied';
      } else {
        const fineLocation = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
        if (!fineLocation) return 'permission_denied';
        const res = await PermissionsAndroid.request(fineLocation);
        if (res !== 'granted') return 'permission_denied';
      }
    }
    // iOS shows its own permission prompt the first time the adapter is used.
    const state = await settledState(getBleManager());
    if (state === State.PoweredOff) return 'bluetooth_off';
    if (state === State.Unauthorized) return 'permission_denied';
    if (state === State.Unsupported) return 'unsupported';
    return null;
  } catch {
    // The Bluetooth module itself could not be reached.
    return 'unsupported';
  }
}

// Maps a scan / connect error onto something the user can act on. Returns
// null when the error is not one of those (out of range, TV off, ...).
export function bleProblemFromError(err: unknown): BleProblem | null {
  switch ((err as BleError | null)?.errorCode) {
    case BleErrorCode.BluetoothPoweredOff:
      return 'bluetooth_off';
    case BleErrorCode.BluetoothUnauthorized:
      return 'permission_denied';
    case BleErrorCode.LocationServicesDisabled:
      return 'location_off';
    case BleErrorCode.BluetoothUnsupported:
      return 'unsupported';
    default:
      return null;
  }
}

const CONNECT_TIMEOUT_MS = 10000;

// Connects to a TV and discovers its services. Throws if it cannot.
export async function connectToTv(deviceId: string): Promise<Device> {
  const m = getBleManager();
  let dev: Device | undefined;
  try {
    dev = await m.connectToDevice(deviceId, { timeout: CONNECT_TIMEOUT_MS });
  } catch (err) {
    // A link that is already open is a success, not a failure: adopt it
    // rather than telling the user they are disconnected.
    if ((err as BleError | null)?.errorCode !== BleErrorCode.DeviceAlreadyConnected) throw err;
    [dev] = await m.devices([deviceId]);
    if (!dev) throw err;
  }
  return dev.discoverAllServicesAndCharacteristics();
}

// Best effort: the link may already be gone, which is the outcome we wanted.
export function disconnectFromTv(deviceId: string): void {
  try {
    getBleManager()
      .cancelDeviceConnection(deviceId)
      .catch(() => {});
  } catch {
    // No Bluetooth module, so there was never a link to close.
  }
}

// Calls back when the TV drops the link (switched off, out of range), so the
// UI can say so before the next keypress fails.
export function watchDisconnect(deviceId: string, onDisconnect: () => void): Subscription {
  return getBleManager().onDeviceDisconnected(deviceId, () => onDisconnect());
}

// Standard HID consumer-control codes sent to TV (subset for a simplified, accessible UI).
export const KEY_CODES: Record<string, number[]> = {
  POWER: [0x30],
  HOME: [0x40],
  BACK: [0x42],
  OK: [0x41],
  UP: [0x43],
  DOWN: [0x44],
  LEFT: [0x45],
  RIGHT: [0x46],
  VOL_UP: [0xe9],
  VOL_DOWN: [0xea],
  MUTE: [0xe2],
  CH_UP: [0x9c],
  CH_DOWN: [0x9d],
};

// Cache of the characteristic that accepted a write, per device id. Service
// discovery over BLE is slow enough to be felt between keypresses on the
// low-RAM phones this app targets.
const writeTargets = new Map<string, { service: string; characteristic: string }>();

export function forgetWriteTarget(deviceId: string): void {
  writeTargets.delete(deviceId);
}

async function findWriteTarget(
  device: Device
): Promise<{ service: string; characteristic: string } | null> {
  const cached = writeTargets.get(device.id);
  if (cached) return cached;
  const services = await device.services();
  for (const s of services) {
    try {
      const chars = await device.characteristicsForService(s.uuid);
      const writable = chars.find((c) => c.isWritableWithoutResponse || c.isWritableWithResponse);
      if (writable) {
        const target = { service: s.uuid, characteristic: writable.uuid };
        writeTargets.set(device.id, target);
        return target;
      }
    } catch {
      // try next service
    }
  }
  return null;
}

// Throws if the key could not be delivered, so callers can tell the user the
// truth instead of showing a confirmation for a write that never landed.
export async function sendKeyToDevice(
  device: Device,
  key: keyof typeof KEY_CODES
): Promise<void> {
  const bytes = KEY_CODES[key];
  if (!bytes) throw new Error(`Unknown key: ${String(key)}`);
  // react-native-ble-plx takes base64. Hermes has no global Buffer, so encode
  // via base64-js rather than relying on a polyfill that may not be loaded.
  const data = fromByteArray(Uint8Array.from(bytes));

  const target = await findWriteTarget(device);
  if (!target) throw new Error('No writable characteristic on device');

  try {
    await device.writeCharacteristicWithResponseForService(
      target.service,
      target.characteristic,
      data
    );
  } catch {
    try {
      await device.writeCharacteristicWithoutResponseForService(
        target.service,
        target.characteristic,
        data
      );
    } catch (err) {
      // A cached target can go stale after a reconnect; drop it so the next
      // press rediscovers rather than failing forever against a dead handle.
      forgetWriteTarget(device.id);
      throw err;
    }
  }
}
