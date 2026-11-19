import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { readAsStringAsync, StorageAccessFramework, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Android can write straight into a folder the user picks (Downloads, Documents, an SD card...). */
export const canSaveToFolder = Platform.OS === 'android';
/** Native can open the system file picker to read a backup back in. */
export const canPickFile = true;
/** What the share action does here, for button labels. */
export const shareVerb = 'Share';

/** Writes the text to a temporary file and opens the share sheet (Drive, email, WhatsApp, Files...). */
export async function shareTextFile(name: string, mimeType: string, content: string, title: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: title,
    UTI: mimeType === 'text/csv' ? 'public.comma-separated-values-text' : 'public.json',
  });
}

/**
 * Asks for a folder (Android's storage access dialog) and writes the file into it.
 * Resolves false if the user backs out. Uses the long-standing storage access API,
 * which works in the installed app and in Expo Go alike.
 */
export async function saveTextFileToFolder(name: string, mimeType: string, content: string): Promise<boolean> {
  const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) return false;
  // Android adds the extension from the file type, so pass the name without it.
  const base = name.replace(/\.[^.]+$/, '');
  const uri = await StorageAccessFramework.createFileAsync(permission.directoryUri, base, mimeType);
  await writeAsStringAsync(uri, content);
  return true;
}

/** Opens the system file picker and returns the chosen file's text, or null if nothing was chosen. */
export async function pickTextFile(mimeTypes: string[]): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: mimeTypes, copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets?.length) return null;
  return readAsStringAsync(picked.assets[0].uri);
}
