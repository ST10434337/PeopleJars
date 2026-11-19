import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { ScrollView, Text } from 'react-native';

import { Row, ui, useGuard } from '@/components/SettingsKit';
import { Card, SectionTitle } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { exportFileName, toCsv } from '@/lib/csv';
import { canSaveToFolder, pickTextFile, saveTextFileToFolder, shareTextFile, shareVerb } from '@/lib/files';
import { useActions, useData } from '@/lib/store';

/** CSV export, backup files and restoring. Exports include locked notes, so they need the passcode. */
export default function BackupSettings() {
  const { allEntries, peopleById } = useData();
  const { exportBackup, restoreBackup } = useActions();
  const { guarded, modal } = useGuard();
  const rowCount = allEntries.reduce((n, e) => n + e.lines.length, 0);

  const csv = () => toCsv(allEntries.map((entry) => ({ entry })), peopleById);

  const shareCsv = async () => {
    if (allEntries.length === 0) {
      notify('Nothing to export yet');
      return;
    }
    try {
      await shareTextFile(exportFileName('quotes', 'csv'), 'text/csv', csv(), 'Export quotes');
    } catch {
      notify('Could not export', 'The file could not be created or shared.');
    }
  };

  const saveCsv = async () => {
    if (allEntries.length === 0) {
      notify('Nothing to export yet');
      return;
    }
    try {
      const name = exportFileName('quotes', 'csv');
      if (await saveTextFileToFolder(name, 'text/csv', csv())) notify('Saved', `${name} is in the folder you chose.`);
    } catch {
      notify('Could not save there', 'Try a different folder, or use Share instead.');
    }
  };

  const shareBackup = async () => {
    try {
      await shareTextFile(exportFileName('backup', 'json'), 'application/json', exportBackup(), 'People Jars backup');
    } catch {
      notify('Could not create the backup file');
    }
  };

  const saveBackup = async () => {
    try {
      const name = exportFileName('backup', 'json');
      if (await saveTextFileToFolder(name, 'application/json', exportBackup())) {
        notify('Saved', `${name} is in the folder you chose.`);
      }
    } catch {
      notify('Could not save there', 'Try a different folder, or use Share instead.');
    }
  };

  const applyBackup = (text: string) => {
    try {
      const result = restoreBackup(text);
      notify('Backup restored', `Added ${result.entries} notes and ${result.people} people. Anything already here was kept.`);
    } catch {
      notify('Could not restore', 'That is not a People Jars backup. Pick the .json backup file, not the CSV.');
    }
  };

  const restoreFromFile = async () => {
    try {
      const text = await pickTextFile(['application/json', 'text/plain', 'application/octet-stream']);
      if (text != null) applyBackup(text);
    } catch {
      notify('Could not open that file');
    }
  };

  const copyBackup = async () => {
    try {
      await Clipboard.setStringAsync(exportBackup());
      notify('Backup copied', 'Paste it somewhere safe, like a note to yourself.');
    } catch {
      notify('Could not copy the backup');
    }
  };

  const restoreFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) notify('Clipboard is empty', 'Copy the backup text first, then tap Restore.');
      else applyBackup(text);
    } catch {
      notify('Could not read the clipboard');
    }
  };

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <SectionTitle>Export to a spreadsheet</SectionTitle>
      <Card style={ui.card}>
        <Text style={ui.body}>
          A CSV file with one row per line: date, time, day, type (quote, joke or fact), person, exact or paraphrase, the
          words, context and flags. Opens in Excel or Google Sheets.
        </Text>
        <Row
          icon="grid-outline"
          label={`${shareVerb} everything as CSV`}
          hint={`${allEntries.length} ${allEntries.length === 1 ? 'note' : 'notes'}, ${rowCount} ${rowCount === 1 ? 'row' : 'rows'}`}
          onPress={() => guarded(shareCsv)}
          last={!canSaveToFolder}
        />
        {canSaveToFolder ? (
          <Row icon="folder-outline" label="Save CSV to a folder" hint="Downloads, Documents, anywhere on the phone" onPress={() => guarded(saveCsv)} last />
        ) : null}
      </Card>

      <SectionTitle style={ui.section}>Backup</SectionTitle>
      <Card style={ui.card}>
        <Text style={ui.body}>
          Everything lives only on this phone, and uninstalling the app deletes it. A backup file holds the whole jar and can
          be restored later. The CSV is for reading; it cannot be restored.
        </Text>
        <Row icon="share-outline" label={`${shareVerb} backup file`} hint="Send it to yourself or to Drive" onPress={() => guarded(shareBackup)} />
        {canSaveToFolder ? <Row icon="folder-outline" label="Save backup to a folder" onPress={() => guarded(saveBackup)} /> : null}
        <Row icon="document-outline" label="Restore from a backup file" hint="Adds what is missing, keeps what is here" onPress={restoreFromFile} />
        <Row icon="copy-outline" label="Copy backup as text" onPress={() => guarded(copyBackup)} />
        <Row icon="clipboard-outline" label="Restore from clipboard" onPress={restoreFromClipboard} last />
      </Card>
      {modal}
    </ScrollView>
  );
}
