#!/usr/bin/env node
/**
 * Runs after every `npm install` (the "postinstall" script).
 *
 * expo-nearby-connections 1.1.1's Android build loads `android/fix-prefab.gradle`,
 * but that file was left out of the npm package, so every Android build fails with
 * "Could not read script ... fix-prefab.gradle as it does not exist".
 *
 * The file is the standard Nitro modules build helper: react-native-nitro-modules
 * ships the same one (the library's GitHub copy is that file minus comments). Copy
 * it in when it is missing. Once a fixed version of the library is installed, this
 * does nothing, and it can be deleted along with the postinstall entry.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'node_modules', 'expo-nearby-connections', 'android', 'fix-prefab.gradle');
const source = path.join(root, 'node_modules', 'react-native-nitro-modules', 'android', 'fix-prefab.gradle');

if (!fs.existsSync(path.dirname(target))) process.exit(0); // library not installed
if (fs.existsSync(target)) process.exit(0); // already there (fixed upstream, or copied before)
if (!fs.existsSync(source)) {
  console.warn('fix-nearby-connections: react-native-nitro-modules has no fix-prefab.gradle to copy; Android builds may fail.');
  process.exit(0);
}
fs.copyFileSync(source, target);
console.log('fix-nearby-connections: added the missing android/fix-prefab.gradle to expo-nearby-connections.');
