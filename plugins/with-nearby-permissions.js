/**
 * Declares Nearby Connections' Android permissions, mostly the way Google's guide
 * does (https://developers.google.com/nearby/connections/android/get-started):
 *
 * - Bluetooth scanning and Nearby Wi-Fi are marked `neverForLocation`, so newer
 *   phones (Android 13+) never ask for location just to find a friend's phone.
 * - Location only applies to Android 12L and older (maxSdkVersion 32), the
 *   versions where Nearby needs it.
 *
 * One deliberate difference from the guide: the guide limits ACCESS_WIFI_STATE,
 * CHANGE_WIFI_STATE, BLUETOOTH and BLUETOOTH_ADMIN to old Android versions, but
 * Google Play services still requires them from apps built with Nearby 19.3.0
 * (what expo-nearby-connections 1.1.1 uses). Seen on a Galaxy A35, Android API 37:
 * "Missing permission: ... does not have required permission
 * android.permission.ACCESS_WIFI_STATE", and advertising was refused. They are
 * normal permissions (granted at install, no prompt, no location), so they are
 * declared on every version.
 *
 * expo-nearby-connections' own plugin adds the same permissions without these
 * details. This plugin is authoritative: it adds any that are missing and sets or
 * removes maxSdkVersion and flags to match RULES, so plugin order and an existing
 * android/ folder (prebuild --no-clean) don't matter.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const RULES = {
  'android.permission.ACCESS_WIFI_STATE': {},
  'android.permission.CHANGE_WIFI_STATE': {},
  'android.permission.BLUETOOTH': {},
  'android.permission.BLUETOOTH_ADMIN': {},
  'android.permission.ACCESS_COARSE_LOCATION': { max: 32 },
  'android.permission.ACCESS_FINE_LOCATION': { max: 32 },
  'android.permission.BLUETOOTH_ADVERTISE': {},
  'android.permission.BLUETOOTH_CONNECT': {},
  'android.permission.BLUETOOTH_SCAN': { flags: 'neverForLocation' },
  'android.permission.NEARBY_WIFI_DEVICES': { flags: 'neverForLocation' },
};

module.exports = function withNearbyPermissions(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const list = (manifest['uses-permission'] = manifest['uses-permission'] || []);
    for (const [name, rule] of Object.entries(RULES)) {
      let entry = list.find((p) => p.$ && p.$['android:name'] === name);
      if (!entry) {
        entry = { $: { 'android:name': name } };
        list.push(entry);
      }
      if (rule.max) entry.$['android:maxSdkVersion'] = String(rule.max);
      else delete entry.$['android:maxSdkVersion'];
      if (rule.flags) entry.$['android:usesPermissionFlags'] = rule.flags;
      else delete entry.$['android:usesPermissionFlags'];
    }
    return cfg;
  });
};
