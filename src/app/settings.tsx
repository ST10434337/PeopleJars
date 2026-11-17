import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { PasscodeModal } from '@/components/PasscodeModal';
import { PersonPicker } from '@/components/PersonPicker';
import { Card, Chip, SectionTitle, Segmented } from '@/components/ui';
import { confirm, notify } from '@/lib/confirm';
import { exportFileName, toCsv } from '@/lib/csv';
import { canSaveToFolder, pickTextFile, saveTextFileToFolder, shareTextFile, shareVerb } from '@/lib/files';
import { isLockable } from '@/lib/model';
import { countTypes } from '@/lib/query';
import { useStore } from '@/lib/store';
import { colors, space } from '@/lib/theme';
import { Person } from '@/lib/types';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
type PassMode = 'unlock' | 'set' | 'change' | 'remove';

export default function SettingsScreen() {
  const {
    allEntries,
    people,
    peopleById,
    hasPasscode,
    unlocked,
    lock,
    settings,
    updateSettings,
    exportBackup,
    restoreBackup,
    eraseAll,
  } = useStore();
  const [passMode, setPassMode] = useState<PassMode | null>(null);
  // Something to run once the passcode has been entered correctly.
  const [afterUnlock, setAfterUnlock] = useState<(() => void) | null>(null);

  const [pickingHidden, setPickingHidden] = useState(false);

  const hiddenPeople = settings.jarHidden.map((id) => peopleById[id]).filter((p): p is Person => !!p);
  // Who is hidden is itself private: names only show when unlocked (or with no passcode).
  const showHiddenNames = !hasPasscode || unlocked || hiddenPeople.length === 0;
  const setHidden = (ids: string[]) => updateSettings({ jarHidden: ids });

  const lockedCount = allEntries.filter((e) => isLockable(e, settings)).length;
  const types = countTypes(allEntries);
  const quoteCount = allEntries.reduce((n, e) => n + e.lines.length, 0);

  /** Exports and erasing touch locked quotes too, so ask for the passcode first. */
  const guarded = (action: () => void) => {
    if (!hasPasscode || unlocked) {
      action();
      return;
    }
    setAfterUnlock(() => action);
    setPassMode('unlock');
  };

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
    <ScrollView contentContainerStyle={styles.content}>
      <SectionTitle>Passcode lock</SectionTitle>
      <Card style={styles.card}>
        <Text style={styles.body}>
          {hasPasscode
            ? unlocked
              ? `Unlocked. ${lockedCount} locked ${lockedCount === 1 ? 'note is' : 'notes are'} showing. They lock again when you leave the app.`
              : `Locked. ${lockedCount} ${lockedCount === 1 ? 'note is' : 'notes are'} hidden everywhere, including the jar.`
            : 'No passcode set, so notes marked [E] are visible to anyone holding your phone. Set one to hide them.'}
        </Text>
        {!hasPasscode ? <Row icon="lock-closed-outline" label="Set passcode" onPress={() => setPassMode('set')} last /> : null}
        {hasPasscode ? (
          <SwitchRow
            icon="document-lock-outline"
            label="Lock all facts"
            hint={
              settings.lockFacts
                ? types.facts === 1
                  ? 'Your 1 fact is hidden while locked.'
                  : `All ${types.facts} facts are hidden while locked.`
                : 'Off: only facts marked [E] are locked.'
            }
            value={settings.lockFacts}
            onChange={() => guarded(() => updateSettings({ lockFacts: !settings.lockFacts }))}
          />
        ) : null}
        {hasPasscode && !unlocked ? <Row icon="lock-open-outline" label="Unlock now" onPress={() => setPassMode('unlock')} /> : null}
        {hasPasscode && unlocked ? <Row icon="lock-closed-outline" label="Lock now" onPress={lock} /> : null}
        {hasPasscode ? <Row icon="key-outline" label="Reset passcode" hint="Needs the current one" onPress={() => setPassMode('change')} /> : null}
        {hasPasscode ? <Row icon="close-circle-outline" label="Remove passcode" onPress={() => setPassMode('remove')} last /> : null}
      </Card>

      <SectionTitle style={styles.section}>Jar</SectionTitle>
      <Card style={styles.card}>
        <Text style={styles.body}>
          Notes from hidden people never come out of the jars: anything they said, told, or that is about them. They still
          show in Search, Stats and their profile.
        </Text>
        {showHiddenNames ? (
          hiddenPeople.length ? (
            <View style={[styles.hiddenList, styles.rowBorder]}>
              {hiddenPeople.map((p) => (
                <Chip
                  key={p.id}
                  label={`${p.name}  ×`}
                  color={p.color}
                  selected
                  onPress={() => guarded(() => setHidden(settings.jarHidden.filter((x) => x !== p.id)))}
                />
              ))}
            </View>
          ) : null
        ) : (
          <View style={[styles.row, styles.rowBorder]}>
            <Ionicons name="eye-off-outline" size={20} color={colors.accent} />
            <Text style={[styles.rowHint, { flex: 1, marginTop: 0 }]}>
              {hiddenPeople.length === 1 ? '1 person is hidden.' : `${hiddenPeople.length} people are hidden.`} Unlock to see
              or change who.
            </Text>
          </View>
        )}
        <Row
          icon="eye-off-outline"
          label="Hide a person from the jar"
          hint={hasPasscode ? 'Needs the passcode' : undefined}
          onPress={() => guarded(() => setPickingHidden(true))}
        />
        <SwitchRow
          icon="calendar-outline"
          label="Show the date"
          hint="On notes drawn from the jar"
          value={settings.jarShowDate}
          onChange={(v) => updateSettings({ jarShowDate: v })}
        />
        <SwitchRow
          icon="time-outline"
          label="Show the time"
          hint={settings.jarShowDate ? undefined : 'Hidden along with the date'}
          value={settings.jarShowDate && settings.jarShowTime}
          disabled={!settings.jarShowDate}
          onChange={(v) => updateSettings({ jarShowTime: v })}
        />
        <SwitchRow
          icon="skull-outline"
          label="Explicit notes in the normal jar too"
          hint={
            settings.explicitInNormalJar
              ? 'While unlocked, [E] notes can come out of either jar.'
              : '[E] notes only come out of the explicit jar.'
          }
          value={settings.explicitInNormalJar}
          onChange={(v) => updateSettings({ explicitInNormalJar: v })}
          last
        />
      </Card>

      <SectionTitle style={styles.section}>Export to a spreadsheet</SectionTitle>
      <Card style={styles.card}>
        <Text style={styles.body}>
          A CSV file with one row per line: date, time, day, type (quote, joke or fact), person, exact or paraphrase, the
          words, context and flags. Opens in Excel or Google Sheets.
        </Text>
        <Row
          icon="grid-outline"
          label={`${shareVerb} everything as CSV`}
          hint={`${allEntries.length} ${allEntries.length === 1 ? 'note' : 'notes'}, ${quoteCount} ${quoteCount === 1 ? 'row' : 'rows'}`}
          onPress={() => guarded(shareCsv)}
          last={!canSaveToFolder}
        />
        {canSaveToFolder ? (
          <Row icon="folder-outline" label="Save CSV to a folder" hint="Downloads, Documents, anywhere on the phone" onPress={() => guarded(saveCsv)} last />
        ) : null}
      </Card>

      <SectionTitle style={styles.section}>Backup</SectionTitle>
      <Card style={styles.card}>
        <Text style={styles.body}>
          Everything lives only on this phone, and uninstalling the app deletes it. A backup file holds the whole jar and can
          be restored later. The CSV is for reading; it cannot be restored.
        </Text>
        <Row icon="share-outline" label={`${shareVerb} backup file`} hint="Send it to yourself or to Drive" onPress={() => guarded(shareBackup)} />
        {canSaveToFolder ? <Row icon="folder-outline" label="Save backup to a folder" onPress={() => guarded(saveBackup)} /> : null}
        <Row icon="document-outline" label="Restore from a backup file" hint="Adds what is missing, keeps what is here" onPress={restoreFromFile} />
        <Row icon="copy-outline" label="Copy backup as text" onPress={() => guarded(copyBackup)} />
        <Row icon="clipboard-outline" label="Restore from clipboard" onPress={restoreFromClipboard} last />
      </Card>

      <SectionTitle style={styles.section}>Import</SectionTitle>
      <Card style={styles.card}>
        <Row icon="logo-whatsapp" label="Import from WhatsApp or a notepad" onPress={() => router.push('/import')} />
        <View style={styles.inline}>
          <Text style={styles.inlineLabel}>Imported dates are written</Text>
          <Segmented
            style={{ width: 190 }}
            value={settings.dayFirst ? 'dmy' : 'mdy'}
            onChange={(v) => updateSettings({ dayFirst: v === 'dmy' })}
            options={[
              { value: 'dmy', label: 'Day/Month' },
              { value: 'mdy', label: 'Month/Day' },
            ]}
          />
        </View>
      </Card>

      <SectionTitle style={styles.section}>Danger</SectionTitle>
      <Card style={styles.card}>
        <Row
          icon="trash-outline"
          label="Erase everything"
          danger
          last
          onPress={() =>
            guarded(() =>
              confirm(
                'Erase everything?',
                `This deletes all ${allEntries.length} notes and ${people.length} people from this phone. It cannot be undone.`,
                'Erase',
                eraseAll,
              ),
            )
          }
        />
      </Card>

      <Text style={styles.about}>
        People Jars · {types.quotes} quotes · {types.jokes} jokes · {types.facts} facts · {people.length} people{'\n'}
        No account. Nothing leaves this device unless you export it.
      </Text>

      <PersonPicker
        visible={pickingHidden}
        title="Hide from the jar"
        allowCreate={false}
        onClose={() => setPickingHidden(false)}
        onPick={(p) => {
          setPickingHidden(false);
          if (!settings.jarHidden.includes(p.id)) setHidden([...settings.jarHidden, p.id]);
        }}
      />

      <PasscodeModal
        visible={passMode !== null}
        mode={passMode ?? 'unlock'}
        onClose={() => {
          setPassMode(null);
          setAfterUnlock(null);
        }}
        onDone={() => {
          const run = afterUnlock;
          setAfterUnlock(null);
          run?.();
        }}
      />
    </ScrollView>
  );
}

function SwitchRow({
  icon,
  label,
  hint,
  value,
  onChange,
  disabled,
  last,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.rowBorder, disabled && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: '#D8CFC0' }}
        thumbColor="#FFFFFF"
        accessibilityLabel={label}
      />
    </View>
  );
}

function Row({
  icon,
  label,
  hint,
  onPress,
  danger,
  last,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}) {
  const tint = danger ? colors.explicit : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={20} color={danger ? colors.explicit : colors.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: tint }]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 48 },
  section: { marginTop: space.xl },
  card: { paddingVertical: 4 },
  body: { fontSize: 14, color: colors.sub, lineHeight: 20, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 16, fontWeight: '700' },
  rowHint: { fontSize: 13, color: colors.sub, marginTop: 1 },
  hiddenList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  inlineLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  about: { textAlign: 'center', color: colors.sub, fontSize: 13, lineHeight: 19, marginTop: space.xl },
});
