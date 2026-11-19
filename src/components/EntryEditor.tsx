import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { formatWhen } from '@/lib/dates';
import { newLine, uid, useData, useLock } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';
import { EntryDraft, EntryType, Person, QuoteKind, QuoteLine } from '@/lib/types';

import { CharacterPicker } from './CharacterPicker';
import { DatePickerModal } from './DatePickerModal';
import { FutureTag } from './FutureTag';
import { PersonPicker } from './PersonPicker';
import { Avatar, Button, Chip, SectionTitle, Segmented } from './ui';

type PickerTarget = { kind: 'line'; id: string } | { kind: 'owner' } | { kind: 'related' };

/**
 * The form for one note. Three shapes:
 *  quote: lines said by real people, each exact or paraphrased, optional context.
 *  joke:  told by one person; lines said by characters that live only in the joke,
 *         with a punchline that stays hidden until tapped (or no punchline).
 *  fact:  something about one person.
 * All three can be related to other people, dated and flagged.
 */
export function EntryEditor({
  initial,
  resetKey,
  onSubmit,
  submitLabel,
  onDelete,
  extraPeople,
  allowUnassigned,
  keyboardOffset = 0,
  header,
}: {
  initial: EntryDraft;
  /** Change this to throw away the form and start again from `initial`. */
  resetKey?: string | number;
  onSubmit: (draft: EntryDraft) => void;
  submitLabel: string;
  onDelete?: () => void;
  extraPeople?: Person[];
  allowUnassigned?: boolean;
  keyboardOffset?: number;
  header?: React.ReactNode;
}) {
  const { people, peopleById } = useData();
  const { hasPasscode } = useLock();
  const [draft, setDraft] = useState<EntryDraft>(initial);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [characterFor, setCharacterFor] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState<Set<string>>(new Set());
  const [dateOpen, setDateOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    setDraft(initial);
    setShowErrors(false);
    setNotesOpen(new Set());
    // Only reset when the caller asks for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const resolve = (id: string | null): Person | undefined =>
    id ? (peopleById[id] ?? extraPeople?.find((p) => p.id === id)) : undefined;
  const findByName = (name: string | undefined): Person | undefined => {
    const n = (name ?? '').trim().toLowerCase();
    if (!n) return undefined;
    return [...(extraPeople ?? []), ...people].find((p) => p.name.toLowerCase() === n);
  };

  const patchLine = (id: string, patch: Partial<QuoteLine>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  /** Switching type keeps what was written, reshaped for the new type. */
  const switchType = (to: EntryType) => {
    setDraft((d) => {
      if (d.type === to) return d;
      const texts = d.lines.map((l) => l.text.trim()).filter(Boolean);
      if (to === 'fact') {
        const owner = d.ownerId ?? d.lines.find((l) => l.personId)?.personId ?? null;
        return { ...d, type: to, ownerId: owner, lines: [{ id: d.lines[0]?.id ?? uid(), personId: null, text: texts.join('\n'), kind: 'direct' }] };
      }
      if (d.type === 'fact') {
        const line: QuoteLine = { ...newLine(to === 'quote' ? d.ownerId : null), text: d.lines[0]?.text ?? '' };
        if (to === 'joke') line.character = '';
        return { ...d, type: to, ownerId: to === 'joke' ? d.ownerId : null, lines: [line], punchline: 'last' };
      }
      if (to === 'joke') {
        return {
          ...d,
          type: to,
          wording: d.lines[0]?.kind ?? 'direct',
          punchline: 'last',
          lines: d.lines.map((l) => ({ ...l, personId: null, character: resolve(l.personId)?.name ?? '' })),
        };
      }
      // joke -> quote: characters that match a real person become that person.
      return {
        ...d,
        type: to,
        ownerId: null,
        lines: d.lines.map(({ character, ...l }) => ({ ...l, kind: d.wording, personId: findByName(character)?.id ?? null })),
      };
    });
  };

  const filled = draft.lines.filter((l) => l.text.trim().length > 0);
  const owner = resolve(draft.ownerId);
  let problem: string | null = null;
  if (draft.type === 'quote') {
    if (filled.length === 0) problem = 'Write at least one line.';
    else if (!allowUnassigned && filled.some((l) => !resolve(l.personId))) problem = 'Choose who said each line.';
  } else if (draft.type === 'joke') {
    if (filled.length === 0) problem = 'Write the joke.';
    else if (!allowUnassigned && !owner) problem = 'Choose who told the joke.';
  } else if (filled.length === 0) problem = 'Write the fact.';
  else if (!allowUnassigned && !owner) problem = 'Choose who the fact is about.';

  const submit = () => {
    if (problem) {
      setShowErrors(true);
      return;
    }
    onSubmit(draft);
  };

  // Where the punchline starts in the form, matching what saving will do.
  const punchIndex = useMemo(() => {
    if (draft.type !== 'joke' || draft.punchline === 'none') return -1;
    if (draft.punchline === 'last') return draft.lines.length > 1 ? draft.lines.length - 1 : -1;
    const i = draft.lines.findIndex((l) => l.id === draft.punchline);
    return i >= 0 ? i : draft.lines.length - 1;
  }, [draft.type, draft.punchline, draft.lines]);

  const characters = useMemo(() => {
    const seen: string[] = [];
    for (const l of draft.lines) {
      const c = (l.character ?? '').trim();
      if (c && !seen.includes(c)) seen.push(c);
    }
    return seen;
  }, [draft.lines]);

  /** Moves a line up (-1) or down (+1). Its person, words and note go with it; a punchline marker on it moves too. */
  const moveLine = (id: string, dir: -1 | 1) =>
    setDraft((d) => {
      const i = d.lines.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= d.lines.length) return d;
      const lines = [...d.lines];
      [lines[i], lines[j]] = [lines[j], lines[i]];
      return { ...d, lines };
    });

  /** Up/down arrows and the bin for a line. */
  const lineTools = (line: QuoteLine, index: number) =>
    draft.lines.length > 1 ? (
      <View style={styles.lineTools}>
        <Pressable
          onPress={() => moveLine(line.id, -1)}
          disabled={index === 0}
          hitSlop={6}
          style={[styles.moveBtn, index === 0 && { opacity: 0.25 }]}
          accessibilityRole="button"
          accessibilityLabel={`Move line ${index + 1} up`}>
          <Ionicons name="chevron-up" size={18} color={colors.ink} />
        </Pressable>
        <Pressable
          onPress={() => moveLine(line.id, 1)}
          disabled={index === draft.lines.length - 1}
          hitSlop={6}
          style={[styles.moveBtn, index === draft.lines.length - 1 && { opacity: 0.25 }]}
          accessibilityRole="button"
          accessibilityLabel={`Move line ${index + 1} down`}>
          <Ionicons name="chevron-down" size={18} color={colors.ink} />
        </Pressable>
        <Pressable onPress={() => removeLine(line.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove line ${index + 1}`}>
          <Ionicons name="trash-outline" size={20} color={colors.sub} />
        </Pressable>
      </View>
    ) : null;

  const removeLine = (id: string) =>
    setDraft((d) => ({
      ...d,
      lines: d.lines.filter((l) => l.id !== id),
      punchline: d.punchline === id ? 'last' : d.punchline,
    }));

  const addLine = () =>
    setDraft((d) => {
      const line = newLine();
      if (d.type === 'joke') {
        // Alternate between the last two speakers, which is how most jokes go.
        const prev = d.lines[d.lines.length - 2]?.character;
        line.character = prev ?? '';
      }
      return { ...d, lines: [...d.lines, line] };
    });

  const ownerButton = (label: string, empty: string) => {
    const missing = showErrors && !allowUnassigned && !owner;
    return (
      <>
        <SectionTitle>{label}</SectionTitle>
        <Pressable
          style={[styles.personBtn, styles.ownerBtn, missing && { borderColor: colors.explicit }]}
          onPress={() => setPicker({ kind: 'owner' })}
          accessibilityRole="button"
          accessibilityLabel={owner ? `${label}: ${owner.name}. Change` : empty}>
          {owner ? (
            <Avatar name={owner.name} color={owner.color} size={28} />
          ) : (
            <Ionicons name="person-circle-outline" size={28} color={colors.faint} />
          )}
          <Text style={[styles.personName, !owner && { color: colors.sub }]} numberOfLines={1}>
            {owner?.name ?? empty}
          </Text>
          <Ionicons name="chevron-down" size={16} color={colors.sub} />
        </Pressable>
      </>
    );
  };

  const contextInput = (
    <>
      <SectionTitle style={styles.gap}>Context (optional)</SectionTitle>
      <TextInput
        value={draft.context}
        onChangeText={(context) => setDraft((d) => ({ ...d, context }))}
        placeholder={
          draft.type === 'joke' ? 'Where or when it was told, e.g. at the braai' : "What was going on? Leave it empty if it's funnier without."
        }
        placeholderTextColor={colors.faint}
        multiline
        style={[styles.input, styles.contextInput]}
        accessibilityLabel="Context"
      />
    </>
  );

  const noteFor = (line: QuoteLine, index: number) => {
    const open = notesOpen.has(line.id) || !!line.note;
    if (!open) {
      return (
        <Text
          style={styles.addNote}
          onPress={() => setNotesOpen((s) => new Set(s).add(line.id))}
          accessibilityRole="button"
          suppressHighlighting>
          + Add a note to this line
        </Text>
      );
    }
    return (
      <TextInput
        value={line.note ?? ''}
        onChangeText={(note) => patchLine(line.id, { note })}
        placeholder={draft.type === 'joke' ? 'e.g. measures about 50 cm with her hands' : 'e.g. while holding a spoon'}
        placeholderTextColor={colors.faint}
        multiline
        autoFocus={!line.note}
        style={[styles.input, styles.noteInput]}
        accessibilityLabel={`Note for line ${index + 1}`}
      />
    );
  };

  const quoteLines = draft.lines.map((line, index) => {
    const person = resolve(line.personId);
    const needsPerson = showErrors && !allowUnassigned && line.text.trim().length > 0 && !person;
    const kindColor = line.kind === 'direct' ? colors.direct : colors.paraphrase;
    return (
      <View key={line.id} style={[styles.lineCard, needsPerson && { borderColor: colors.explicit }]}>
        <View style={styles.lineTop}>
          <Pressable
            style={[styles.personBtn, needsPerson && { borderColor: colors.explicit }]}
            onPress={() => setPicker({ kind: 'line', id: line.id })}
            accessibilityRole="button"
            accessibilityLabel={person ? `Said by ${person.name}. Change person` : 'Choose who said it'}>
            {person ? (
              <Avatar name={person.name} color={person.color} size={26} />
            ) : (
              <Ionicons name="person-circle-outline" size={26} color={colors.faint} />
            )}
            <Text style={[styles.personName, !person && { color: colors.sub }]} numberOfLines={1}>
              {person?.name ?? 'Who said it?'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.sub} />
          </Pressable>
          {lineTools(line, index)}
        </View>
        <View style={styles.quoteRow}>
          <Text style={[styles.quoteMark, { color: kindColor }]}>{line.kind === 'direct' ? '“' : '‘'}</Text>
          <TextInput
            value={line.text}
            onChangeText={(text) => patchLine(line.id, { text })}
            placeholder={line.kind === 'direct' ? 'Their exact words' : 'Roughly what they said'}
            placeholderTextColor={colors.faint}
            multiline
            style={[styles.input, styles.quoteInput]}
            accessibilityLabel={`Line ${index + 1} text`}
          />
          <Text style={[styles.quoteMark, { color: kindColor, alignSelf: 'flex-end' }]}>{line.kind === 'direct' ? '”' : '’'}</Text>
        </View>
        <Segmented<QuoteKind>
          value={line.kind}
          onChange={(kind) => patchLine(line.id, { kind })}
          options={[
            { value: 'direct', label: '“Exact words”', color: colors.direct },
            { value: 'paraphrase', label: '‘Paraphrase’', color: colors.paraphrase },
          ]}
        />
        {noteFor(line, index)}
      </View>
    );
  });

  const jokeLines = draft.lines.map((line, index) => {
    const character = (line.character ?? '').trim();
    const narration = !character;
    const inPunchline = punchIndex >= 0 && index >= punchIndex;
    const startsPunchline = index === punchIndex;
    const markColor = draft.wording === 'direct' ? colors.direct : colors.paraphrase;
    return (
      <View key={line.id}>
        {startsPunchline ? (
          <View style={styles.punchDivider}>
            <View style={styles.punchRule} />
            <Ionicons name="eye-off-outline" size={14} color={colors.accent} />
            <Text style={styles.punchDividerText}>Punchline, hidden until tapped</Text>
            <View style={styles.punchRule} />
          </View>
        ) : null}
        <View style={[styles.lineCard, inPunchline && styles.punchCard]}>
          <View style={styles.lineTop}>
            <Pressable
              style={styles.personBtn}
              onPress={() => setCharacterFor(line.id)}
              accessibilityRole="button"
              accessibilityLabel={narration ? 'Narration. Change who says this line' : `Said by ${character}. Change`}>
              <Ionicons name={narration ? 'book-outline' : 'chatbubble-outline'} size={20} color={narration ? colors.sub : colors.accent} />
              <Text style={[styles.personName, narration && { color: colors.sub, fontWeight: '600' }]} numberOfLines={1}>
                {narration ? 'Narration' : character}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.sub} />
            </Pressable>
            {lineTools(line, index)}
          </View>
          <View style={styles.quoteRow}>
            {!narration ? <Text style={[styles.quoteMark, { color: markColor }]}>{draft.wording === 'direct' ? '“' : '‘'}</Text> : null}
            <TextInput
              value={line.text}
              onChangeText={(text) => patchLine(line.id, { text })}
              placeholder={narration ? 'What happens, e.g. Someone asks her a question.' : 'What they say'}
              placeholderTextColor={colors.faint}
              multiline
              style={[styles.input, styles.quoteInput, narration && { fontStyle: 'italic' }]}
              accessibilityLabel={`Joke line ${index + 1} text`}
            />
            {!narration ? (
              <Text style={[styles.quoteMark, { color: markColor, alignSelf: 'flex-end' }]}>{draft.wording === 'direct' ? '”' : '’'}</Text>
            ) : null}
          </View>
          {noteFor(line, index)}
          {draft.punchline !== 'none' && draft.lines.length > 1 && !startsPunchline ? (
            <Chip
              label="Punchline starts here"
              icon="eye-off-outline"
              style={{ alignSelf: 'flex-start' }}
              onPress={() =>
                setDraft((d) => ({ ...d, punchline: index === d.lines.length - 1 ? 'last' : line.id }))
              }
            />
          ) : null}
        </View>
      </View>
    );
  });

  const related = draft.related.map((id) => resolve(id)).filter((p): p is Person => !!p);

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={keyboardOffset} style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        {header}

        <SectionTitle>What is it?</SectionTitle>
        <Segmented<EntryType>
          value={draft.type}
          onChange={switchType}
          options={[
            { value: 'quote', label: 'Quote' },
            { value: 'joke', label: 'Joke' },
            { value: 'fact', label: 'Fact' },
          ]}
        />
        <Text style={styles.hint}>
          {draft.type === 'quote'
            ? 'Something people said. One or more lines.'
            : draft.type === 'joke'
              ? 'A joke someone told. The punchline stays hidden until you tap it.'
              : 'Something you know about a person. Not counted in the stats.'}
        </Text>

        {draft.type === 'quote' ? (
          <>
            {contextInput}
            <SectionTitle style={styles.gap}>Who said what</SectionTitle>
            <View style={{ gap: space.md }}>{quoteLines}</View>
            <Button label="Add another line" icon="add" variant="secondary" onPress={addLine} style={{ marginTop: space.md }} />
          </>
        ) : null}

        {draft.type === 'joke' ? (
          <>
            <View style={styles.gap}>{ownerButton('Told by', 'Who told it?')}</View>
            {contextInput}
            <SectionTitle style={styles.gap}>The joke</SectionTitle>
            <View style={{ gap: space.md }}>{jokeLines}</View>
            <Button label="Add another line" icon="add" variant="secondary" onPress={addLine} style={{ marginTop: space.md }} />
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>No punchline</Text>
                <Text style={styles.switchHint}>
                  {draft.punchline === 'none'
                    ? 'The whole joke shows straight away.'
                    : draft.lines.length > 1
                      ? 'The last line is the punchline unless you pick an earlier one.'
                      : 'Add another line to hide a punchline.'}
                </Text>
              </View>
              <Switch
                value={draft.punchline === 'none'}
                onValueChange={(on) => setDraft((d) => ({ ...d, punchline: on ? 'none' : 'last' }))}
                trackColor={{ true: colors.accent, false: '#D8CFC0' }}
                thumbColor="#FFFFFF"
                accessibilityLabel="No punchline"
              />
            </View>
            <SectionTitle style={styles.gap}>Wording</SectionTitle>
            <Segmented<QuoteKind>
              value={draft.wording}
              onChange={(wording) => setDraft((d) => ({ ...d, wording }))}
              options={[
                { value: 'direct', label: '“Word for word”', color: colors.direct },
                { value: 'paraphrase', label: '‘Paraphrased’', color: colors.paraphrase },
              ]}
            />
          </>
        ) : null}

        {draft.type === 'fact' ? (
          <>
            <View style={styles.gap}>{ownerButton('About', 'Who is it about?')}</View>
            <SectionTitle style={styles.gap}>The fact</SectionTitle>
            <TextInput
              value={draft.lines[0]?.text ?? ''}
              onChangeText={(text) =>
                setDraft((d) => ({ ...d, lines: [{ ...(d.lines[0] ?? newLine()), text }] }))
              }
              placeholder="e.g. Cannot whistle. Has never seen Star Wars."
              placeholderTextColor={colors.faint}
              multiline
              style={[styles.input, styles.factInput]}
              accessibilityLabel="The fact"
            />
          </>
        ) : null}

        <SectionTitle style={styles.gapXl}>Related to (optional)</SectionTitle>
        <View style={styles.wrap}>
          {related.map((p) => (
            <Chip
              key={p.id}
              label={`${p.name}  ×`}
              selected
              color={p.color}
              onPress={() => setDraft((d) => ({ ...d, related: d.related.filter((x) => x !== p.id) }))}
            />
          ))}
          <Chip label="Add person" icon="person-add-outline" onPress={() => setPicker({ kind: 'related' })} />
        </View>
        <Text style={styles.hint}>Shows up on their profile too.</Text>

        <SectionTitle style={styles.gapXl}>When</SectionTitle>
        <Segmented
          value={draft.dateMode}
          onChange={(dateMode) => {
            setDraft((d) => ({ ...d, dateMode }));
            if (dateMode === 'date') setDateOpen(true);
          }}
          options={[
            { value: 'now', label: 'Just now' },
            { value: 'date', label: 'Pick a date' },
            { value: 'none', label: 'No date' },
          ]}
        />
        {draft.dateMode === 'date' ? (
          <>
            <Pressable style={styles.dateRow} onPress={() => setDateOpen(true)} accessibilityRole="button">
              <Ionicons name="calendar-outline" size={20} color={colors.accent} />
              <Text style={styles.dateText}>{formatWhen(draft.date, draft.hasTime)}</Text>
              <Text style={styles.dateChange}>Change</Text>
            </Pressable>
            <FutureTag ms={draft.date} hasTime={draft.hasTime} style={{ marginTop: space.sm }} />
          </>
        ) : (
          <Text style={styles.hint}>
            {draft.dateMode === 'now'
              ? 'Stamped with the date and time when you save.'
              : 'Saved without a date. It is left out of the time charts.'}
          </Text>
        )}

        <SectionTitle style={styles.gapXl}>Flags</SectionTitle>
        <View style={styles.flags}>
          <Pressable
            style={[styles.flag, draft.explicit && { backgroundColor: colors.explicitSoft, borderColor: colors.explicit }]}
            onPress={() => setDraft((d) => ({ ...d, explicit: !d.explicit }))}
            accessibilityRole="switch"
            accessibilityState={{ checked: draft.explicit }}
            accessibilityLabel="Explicit">
            <Text style={[styles.flagTag, draft.explicit && { color: colors.explicit }]}>[E]</Text>
            <Text style={[styles.flagLabel, draft.explicit && { color: colors.explicit }]}>Explicit</Text>
          </Pressable>
          <Pressable
            style={[styles.flag, draft.starred && { backgroundColor: '#FFF4D1', borderColor: colors.star }]}
            onPress={() => setDraft((d) => ({ ...d, starred: !d.starred }))}
            accessibilityRole="switch"
            accessibilityState={{ checked: draft.starred }}
            accessibilityLabel="Favourite">
            <Ionicons name={draft.starred ? 'star' : 'star-outline'} size={18} color={draft.starred ? colors.star : colors.sub} />
            <Text style={[styles.flagLabel, draft.starred && { color: '#8A6400' }]}>Favourite</Text>
          </Pressable>
        </View>
        {draft.type === 'fact' ? (
          <Text style={styles.hint}>
            {hasPasscode
              ? 'Mark it [E] to lock this fact behind your passcode.'
              : 'Mark it [E] to keep it private once you set a passcode in Settings.'}
          </Text>
        ) : null}

        {showErrors && problem ? <Text style={styles.error}>{problem}</Text> : null}

        <Button label={submitLabel} icon="checkmark" onPress={submit} style={{ marginTop: space.xl }} />
        {onDelete ? (
          <Button label="Delete this note" icon="trash-outline" variant="ghost" onPress={onDelete} style={{ marginTop: space.md }} />
        ) : null}
      </ScrollView>

      <PersonPicker
        visible={picker !== null}
        title={
          picker?.kind === 'related'
            ? 'Related to…'
            : picker?.kind === 'owner'
              ? draft.type === 'joke'
                ? 'Who told it?'
                : 'Who is it about?'
              : 'Who said it?'
        }
        selectedId={
          picker?.kind === 'line' ? draft.lines.find((l) => l.id === picker.id)?.personId : picker?.kind === 'owner' ? draft.ownerId : undefined
        }
        extraPeople={extraPeople}
        onClose={() => setPicker(null)}
        onPick={(person) => {
          if (picker?.kind === 'line') patchLine(picker.id, { personId: person.id });
          else if (picker?.kind === 'owner') setDraft((d) => ({ ...d, ownerId: person.id }));
          else if (picker?.kind === 'related')
            setDraft((d) => (d.related.includes(person.id) ? d : { ...d, related: [...d.related, person.id] }));
          setPicker(null);
        }}
      />
      <CharacterPicker
        visible={characterFor !== null}
        characters={characters}
        current={draft.lines.find((l) => l.id === characterFor)?.character ?? ''}
        onClose={() => setCharacterFor(null)}
        onPick={(character) => {
          if (characterFor) patchLine(characterFor, { character });
          setCharacterFor(null);
        }}
      />
      <DatePickerModal
        visible={dateOpen}
        value={draft.date}
        hasTime={draft.hasTime}
        onClose={() => setDateOpen(false)}
        onConfirm={(date, hasTime) => {
          setDraft((d) => ({ ...d, date, hasTime, dateMode: 'date' }));
          setDateOpen(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 48 },
  gap: { marginTop: space.lg },
  gapXl: { marginTop: space.xl },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  contextInput: { minHeight: 48, textAlignVertical: 'top', fontStyle: 'italic' },
  factInput: { minHeight: 110, textAlignVertical: 'top' },
  noteInput: { minHeight: 40, textAlignVertical: 'top', fontStyle: 'italic', fontSize: 14, backgroundColor: colors.bg },
  addNote: { fontSize: 13.5, fontWeight: '700', color: colors.accent, alignSelf: 'flex-start', paddingVertical: 2 },
  lineCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.md,
  },
  punchCard: { borderColor: colors.accent, borderStyle: 'dashed', backgroundColor: '#FFF9F4' },
  punchDivider: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: space.md },
  punchRule: { flex: 1, height: 1, backgroundColor: colors.accent, opacity: 0.4 },
  punchDividerText: { fontSize: 12, fontWeight: '800', color: colors.accent },
  lineTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineTools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  moveBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    backgroundColor: colors.bg,
  },
  ownerBtn: { flex: 0, backgroundColor: colors.card, paddingVertical: 8 },
  personName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  quoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  quoteMark: { fontSize: 34, fontWeight: '800', lineHeight: 40, width: 16, textAlign: 'center' },
  quoteInput: { flex: 1, minHeight: 64, textAlignVertical: 'top', backgroundColor: colors.bg },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  switchLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  switchHint: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dateText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  dateChange: { fontSize: 14, fontWeight: '700', color: colors.accent },
  hint: { fontSize: 13, color: colors.sub, marginTop: space.sm, lineHeight: 18 },
  flags: { flexDirection: 'row', gap: space.md },
  flag: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  flagTag: { fontSize: 14, fontWeight: '900', color: colors.sub },
  flagLabel: { fontSize: 15, fontWeight: '700', color: colors.sub },
  error: { color: colors.explicit, fontWeight: '700', marginTop: space.lg, textAlign: 'center' },
});
