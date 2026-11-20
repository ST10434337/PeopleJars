import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteBody } from '@/components/EntryCard';
import { EntryEditor } from '@/components/EntryEditor';
import { Button, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { goBack } from '@/lib/nav';
import { formatWhen } from '@/lib/dates';
import { useNoteResolve } from '@/lib/me';
import { parseImport } from '@/lib/parseImport';
import { mapPeople } from '@/lib/model';
import { draftToEntry, newDraft, uid, useActions, useData, useMe, useSettings } from '@/lib/store';
import { colors, personColors, radius, space } from '@/lib/theme';
import { Entry, EntryDraft, Person } from '@/lib/types';

interface Item {
  key: string;
  draft: EntryDraft;
  include: boolean;
  duplicate: boolean;
}

const signature = (saidAt: number | null, texts: string[]) => `${saidAt ?? 'x'}|${texts.join('|').toLowerCase()}`;

const EXAMPLE = `[16/11, 21:10] You: Dave: "I'm not saying I'm Batman"
[16/11, 21:12] You: At the braai
Sam: 'something about not trusting ducks'
Dave: "Ducks know what they did"`;

export default function ImportScreen() {
  const { people, allEntries } = useData();
  const { meId } = useMe();
  const settings = useSettings();
  const { updateSettings, addEntries } = useActions();
  const insets = useSafeAreaInsets();

  const [text, setText] = useState('');
  const [splitBy, setSplitBy] = useState<'blank' | 'line'>('blank');
  const [senderIsSpeaker, setSenderIsSpeaker] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [pending, setPending] = useState<Person[]>([]);
  const [editing, setEditing] = useState<string | null>(null);

  const resolve = useNoteResolve((id) => pending.find((p) => p.id === id));

  const preview = () => {
    const parsed = parseImport(text, {
      dayFirst: settings.dayFirst,
      splitBy,
      senderIsSpeaker,
      knownNames: people.map((p) => p.name),
    });
    if (parsed.length === 0) {
      notify('Nothing to import', 'No quotes were found in that text.');
      return;
    }
    const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
    const fresh: Person[] = [];
    const idFor = (speaker: string | null): string | null => {
      if (!speaker) return null;
      const key = speaker.toLowerCase();
      // WhatsApp calls your own messages "You"; once Me is set, "You" and "Me" are that person.
      if (meId && (key === 'you' || key === 'me')) return meId;
      const existing = byName.get(key);
      if (existing) return existing;
      const id = `new:${key}`;
      byName.set(key, id);
      fresh.push({
        id,
        name: speaker,
        color: personColors[(people.length + fresh.length) % personColors.length],
        createdAt: Date.now(),
      });
      return id;
    };
    const seen = new Set(allEntries.map((e) => signature(e.saidAt, e.lines.map((l) => l.text))));
    const next: Item[] = parsed.map((p) => {
      const sig = signature(p.saidAt, p.lines.map((l) => l.text));
      const duplicate = seen.has(sig);
      seen.add(sig);
      return {
        key: uid(),
        include: !duplicate,
        duplicate,
        draft: {
          ...newDraft('quote'),
          lines: p.lines.map((l) => ({ id: uid(), personId: idFor(l.speaker), text: l.text, kind: l.kind })),
          context: p.context,
          dateMode: p.saidAt == null ? 'none' : 'date',
          date: p.saidAt ?? Date.now(),
          hasTime: p.hasTime,
          explicit: p.explicit,
        },
      };
    });
    setPending(fresh);
    setItems(next);
  };

  const included = useMemo(() => (items ?? []).filter((i) => i.include), [items]);
  const quoteCount = included.reduce((n, i) => n + i.draft.lines.length, 0);
  const usedNewPeople = useMemo(() => {
    const used = new Set<string>();
    for (const i of included) {
      const refs = [i.draft.ownerId, ...i.draft.related, ...i.draft.lines.map((l) => l.personId)];
      for (const id of refs) if (id?.startsWith('new:')) used.add(id);
    }
    return pending.filter((p) => used.has(p.id));
  }, [included, pending]);
  const missingPerson = (d: EntryDraft) =>
    d.type === 'quote' ? d.lines.some((l) => l.text.trim() && !l.personId) : !d.ownerId;
  const unassigned = included.filter((i) => missingPerson(i.draft)).length;

  const commit = () => {
    const idMap: Record<string, string> = {};
    const newPeople: Person[] = usedNewPeople.map((p) => {
      const real = { ...p, id: uid() };
      idMap[p.id] = real.id;
      return real;
    });
    const entries: Entry[] = included.map((i) => mapPeople(draftToEntry(i.draft, 'import'), (id) => idMap[id] ?? id));
    addEntries(entries, newPeople);
    notify(
      `Imported ${entries.length} ${entries.length === 1 ? 'note' : 'notes'}`,
      newPeople.length ? `Added ${newPeople.length} new ${newPeople.length === 1 ? 'person' : 'people'}.` : undefined,
    );
    goBack();
  };

  const editingItem = items?.find((i) => i.key === editing) ?? null;

  // ------------------------------------------------------------------ paste
  if (!items) {
    return (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={insets.top + 56}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.lead}>
            Paste messages copied from WhatsApp, or notes from anywhere. Timestamps like [16/11, 21:10] are kept; no year
            means this year.
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={EXAMPLE}
            placeholderTextColor={colors.faint}
            multiline
            style={styles.paste}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Text to import"
          />
          <View style={styles.row}>
            <Button
              label="Paste from clipboard"
              icon="clipboard-outline"
              variant="secondary"
              small
              onPress={async () => {
                try {
                  const clip = await Clipboard.getStringAsync();
                  if (clip) setText((t) => (t ? `${t}\n${clip}` : clip));
                  else notify('Clipboard is empty');
                } catch {
                  notify('Could not read the clipboard', 'Paste into the box instead.');
                }
              }}
            />
            {text ? <Button label="Clear" variant="ghost" small onPress={() => setText('')} /> : null}
          </View>

          <SectionTitle style={{ marginTop: space.xl }}>How to read it</SectionTitle>
          <View style={styles.option}>
            <Text style={styles.optionLabel}>Dates are written</Text>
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
          <View style={styles.option}>
            <Text style={styles.optionLabel}>Notes without timestamps are split by</Text>
            <Segmented
              style={{ width: 190 }}
              value={splitBy}
              onChange={setSplitBy}
              options={[
                { value: 'blank', label: 'Blank line' },
                { value: 'line', label: 'Every line' },
              ]}
            />
          </View>
          <View style={styles.option}>
            <View style={{ flex: 1 }}>
              <Text style={styles.optionLabel}>WhatsApp sender is the speaker</Text>
              <Text style={styles.optionHint}>
                Off: the sender's name (you, in a chat with yourself) is ignored. On: it is used for lines that name nobody.
              </Text>
            </View>
            <Switch
              value={senderIsSpeaker}
              onValueChange={setSenderIsSpeaker}
              trackColor={{ true: colors.accent, false: '#D8CFC0' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <SectionTitle style={{ marginTop: space.xl }}>What it understands</SectionTitle>
          <View style={styles.legend}>
            <Text style={styles.legendLine}>
              <Text style={styles.mono}>Dave: "exact words"</Text> → exact quote
            </Text>
            <Text style={styles.legendLine}>
              <Text style={styles.mono}>Dave: 'the gist'</Text> → paraphrase
            </Text>
            <Text style={styles.legendLine}>
              <Text style={styles.mono}>"exact words" - Dave</Text> → also fine
            </Text>
            <Text style={styles.legendLine}>
              <Text style={styles.mono}>[E]</Text> anywhere → marked explicit
            </Text>
            <Text style={styles.legendLine}>Any other line → context</Text>
          </View>

          <Button label="Preview" icon="eye-outline" onPress={preview} disabled={!text.trim()} style={{ marginTop: space.xl }} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ---------------------------------------------------------------- preview
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: 'Check before importing' }} />
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
        ListHeaderComponent={
          <View style={{ marginBottom: space.md, gap: space.sm }}>
            <Text style={styles.summary}>
              {included.length} of {items.length} notes · {quoteCount} quotes
            </Text>
            {usedNewPeople.length ? (
              <Text style={styles.summarySub}>
                New people: {usedNewPeople.map((p) => p.name).join(', ')}
              </Text>
            ) : null}
            {unassigned ? (
              <Text style={[styles.summarySub, { color: colors.explicit }]}>
                {unassigned} {unassigned === 1 ? 'note is' : 'notes are'} missing a person. Tap to fix, or import and fix
                later.
              </Text>
            ) : null}
            <View style={styles.row}>
              <Button label="Back to text" icon="arrow-back" variant="ghost" small onPress={() => setItems(null)} />
              <Button
                label={included.length === items.length ? 'Select none' : 'Select all'}
                variant="ghost"
                small
                onPress={() => {
                  const all = included.length !== items.length;
                  setItems(items.map((i) => ({ ...i, include: all })));
                }}
              />
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="document-outline" title="Nothing found" />}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        renderItem={({ item }) => {
          const missing = missingPerson(item.draft);
          return (
            <View style={[styles.item, !item.include && { opacity: 0.5 }]}>
              <Pressable
                onPress={() => setItems(items.map((i) => (i.key === item.key ? { ...i, include: !i.include } : i)))}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.include }}
                accessibilityLabel="Include this note">
                <Ionicons
                  name={item.include ? 'checkbox' : 'square-outline'}
                  size={26}
                  color={item.include ? colors.accent : colors.faint}
                />
              </Pressable>
              <Pressable style={{ flex: 1, gap: 8 }} onPress={() => setEditing(item.key)} accessibilityRole="button" accessibilityHint="Edit before importing">
                <NoteBody note={draftToEntry(item.draft, 'import')} resolve={resolve} />
                <View style={styles.itemFooter}>
                  <Text style={styles.itemWhen}>
                    {item.draft.dateMode === 'none' ? 'No date' : formatWhen(item.draft.date, item.draft.hasTime)}
                  </Text>
                  {item.draft.explicit ? <Text style={[styles.tag, { color: colors.explicit }]}>[E]</Text> : null}
                  {missing ? <Text style={[styles.tag, { color: colors.explicit }]}>needs a person</Text> : null}
                  {item.duplicate ? <Text style={[styles.tag, { color: colors.sub }]}>already in jar</Text> : null}
                  <Ionicons name="pencil" size={15} color={colors.sub} />
                </View>
              </Pressable>
            </View>
          );
        }}
      />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <Button
          label={`Import ${included.length} ${included.length === 1 ? 'note' : 'notes'}`}
          icon="download-outline"
          onPress={commit}
          disabled={included.length === 0}
        />
      </View>

      <Modal visible={!!editingItem} animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Fix up this note</Text>
            <Pressable onPress={() => setEditing(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={colors.ink} />
            </Pressable>
          </View>
          {editingItem ? (
            <EntryEditor
              initial={editingItem.draft}
              resetKey={editingItem.key}
              submitLabel="Done"
              allowUnassigned
              extraPeople={pending}
              keyboardOffset={insets.top}
              onSubmit={(draft) => {
                const lines = draft.lines.filter((l) => l.text.trim());
                setItems((items ?? []).map((i) => (i.key === editingItem.key ? { ...i, draft: { ...draft, lines } } : i)));
                setEditing(null);
              }}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 48 },
  lead: { fontSize: 15, color: colors.sub, lineHeight: 21, marginBottom: space.md },
  paste: {
    minHeight: 190,
    maxHeight: 320,
    textAlignVertical: 'top',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.md, flexWrap: 'wrap' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  optionHint: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  legend: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
  },
  legendLine: { fontSize: 14, color: colors.sub },
  mono: { fontWeight: '700', color: colors.ink },
  summary: { fontSize: 18, fontWeight: '800', color: colors.ink },
  summarySub: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  item: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  itemFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  itemWhen: { fontSize: 12.5, color: colors.sub, flexGrow: 1 },
  tag: { fontSize: 12, fontWeight: '800' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
