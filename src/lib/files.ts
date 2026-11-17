import { Directory, File, Paths } from 'expo-file-system';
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

/** Asks for a folder and writes the file into it. Resolves false if the user backs out. */
export async function saveTextFileToFolder(name: string, mimeType: string, content: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return false; // picker dismissed
  }
  const file = folder.createFile(name, mimeType);
  await file.write(content);
  return true;
}

/** Opens the file picker and returns the chosen file's text, or null if nothing was chosen. */
export async function pickTextFile(mimeTypes: string[]): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes });
  if (picked.canceled) return null;
  return picked.result.text();
}
