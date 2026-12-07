import { PermissionsAndroid, Platform } from 'react-native';
import WifiManager from 'react-native-wifi-reborn';
import * as Location from 'expo-location';
import type { APReading } from '../../types';

export type ScanFailureReason = 'permission_denied' | 'location_off' | 'wifi_off' | 'no_results';

export interface ScanResult {
  readings: APReading[];
  reason?: ScanFailureReason;
}

function normalizeResults(results: any): any[] {
  if (!results) return [];
  if (typeof results === 'string') {
    try {
      const parsed = JSON.parse(results);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(results) ? results : [];
}

function toReadings(results: any): APReading[] {
  return normalizeResults(results)
    .map((ap: any) => {
      const rawBssid = ap?.BSSID ?? ap?.bssid ?? ap?.mac ?? '';
      const ssid = String(ap?.SSID ?? ap?.ssid ?? '');
      const rssiRaw = ap?.level ?? ap?.RSSI ?? ap?.rssi ?? ap?.signalLevel;
      const frequencyRaw = ap?.frequency ?? ap?.freq ?? 0;
      const rssi = typeof rssiRaw === 'number' ? rssiRaw : Number(rssiRaw);
      const frequency = typeof frequencyRaw === 'number' ? frequencyRaw : Number(frequencyRaw);
      const bssid = String(rawBssid || (ssid ? `ssid:${ssid}` : ''));
      return {
        bssid,
        ssid,
        rssi: Number.isFinite(rssi) ? rssi : -100,
        frequency: Number.isFinite(frequency) ? frequency : 0,
      };
    })
    .filter((ap) => ap.bssid && ap.bssid !== '00:00:00:00:00:00');
}

async function ensureWifiScanPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const perms: string[] = [
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ];
    const nearbyPerm = (PermissionsAndroid.PERMISSIONS as any).NEARBY_WIFI_DEVICES;
    if (Number(Platform.Version) >= 33 && nearbyPerm) {
      perms.push(nearbyPerm);
    }
    const res = (await PermissionsAndroid.requestMultiple(perms as any)) as any;
    const fineOk = res[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
    const coarseOk = res[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
    const nearbyOk = !nearbyPerm || Number(Platform.Version) < 33 || res[nearbyPerm] === PermissionsAndroid.RESULTS.GRANTED;
    return (fineOk || coarseOk) && nearbyOk;
  } catch {
    return true;
  }
}

async function ensureLocationEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const enabled = await Location.hasServicesEnabledAsync();
    return !!enabled;
  } catch {
    return true;
  }
}

async function ensureWifiEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    if (typeof (WifiManager as any).isEnabled === 'function') {
      return !!(await (WifiManager as any).isEnabled());
    }
  } catch {}
  return true;
}

export async function scanWifiDetailed(): Promise<ScanResult> {
  if (Platform.OS === 'ios') {
    try {
      const ssid = await WifiManager.getCurrentWifiSSID();
      if (ssid) {
        return { readings: [{ bssid: `ssid:${ssid}`, ssid: String(ssid), rssi: -50, frequency: 0 }] };
      }
      return { readings: [], reason: 'no_results' };
    } catch {
      return { readings: [], reason: 'no_results' };
    }
  }

  const hasPerm = await ensureWifiScanPermission();
  const locationOn = await ensureLocationEnabled();
  const wifiOn = await ensureWifiEnabled();

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const results = await WifiManager.reScanAndLoadWifiList();
      const readings = toReadings(results);
      if (readings.length > 0) return { readings };
    } catch {}

    try {
      const results = await WifiManager.loadWifiList();
      const readings = toReadings(results);
      if (readings.length > 0) return { readings };
    } catch {}

    try {
      const results = await (WifiManager as any).getWifiList?.();
      const readings = toReadings(results);
      if (readings.length > 0) return { readings };
    } catch {}

    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  try {
    const ssidRaw = await WifiManager.getCurrentWifiSSID?.();
    const bssidRaw = await (WifiManager as any).getBSSID?.();
    const level = await (WifiManager as any).getCurrentSignalStrength?.();
    const ssid = String(ssidRaw || '').trim();
    const bssid = String(bssidRaw || '').trim();
    const unknownSsid = !ssid || ssid === '<unknown ssid>' || ssid === '0x' || ssid.toLowerCase() === 'unknown ssid';
    if (!unknownSsid || (bssid && bssid !== '00:00:00:00:00:00')) {
      const rssi = typeof level === 'number' ? level : Number(level);
      const finalSsid = unknownSsid ? 'Connected WiFi' : ssid;
      const finalBssid = bssid && bssid !== '00:00:00:00:00:00' ? bssid : `ssid:${finalSsid}`;
      return {
        readings: [{
          bssid: finalBssid,
          ssid: finalSsid,
          rssi: Number.isFinite(rssi) ? rssi : -50,
          frequency: 0,
        }],
      };
    }
  } catch {}

  if (!hasPerm) return { readings: [], reason: 'permission_denied' };
  if (!locationOn) return { readings: [], reason: 'location_off' };
  if (!wifiOn) return { readings: [], reason: 'wifi_off' };
  return { readings: [], reason: 'no_results' };
}

export async function scanWifi(): Promise<APReading[]> {
  const result = await scanWifiDetailed();
  return result.readings;
}

export function scanWifiWithTimeout(timeoutMs = 6000): Promise<APReading[]> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve([]);
    }, timeoutMs);

    scanWifi()
      .then((result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve([]);
      });
  });
}

export function scanWifiDetailedWithTimeout(timeoutMs = 6000): Promise<ScanResult> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ readings: [], reason: 'no_results' });
    }, timeoutMs);

    scanWifiDetailed()
      .then((result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ readings: [], reason: 'no_results' });
      });
  });
}

export function scanToMap(scan: APReading[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const ap of scan) {
    map[ap.bssid] = ap.rssi;
  }
  return map;
}
