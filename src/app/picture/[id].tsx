import * as Sharing from 'expo-sharing';
import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { ShareCard } from '@/components/ShareCard';
import { BottomBar } from '@/components/ShareKit';
import { SwitchRow, ui } from '@/components/SettingsKit';
import { Button, Card, Chip, EmptyState, SectionTitle, Segmented } from '@/components/ui';
import { notify } from '@/lib/confirm';
import { paperColor } from '@/lib/reading';
import {
  applyLook,
  linePeople,
  PICTURE_COLORS,
  PICTURE_H,
  PICTURE_LOOKS,
  PICTURE_PX,
  PICTURE_W,
  PictureFont,
  PictureOptions,
  PictureSize,
} from '@/lib/sharePicture';
import { useData, useSettings } from '@/lib/store';
import { colors, radius, space } from '@/lib/theme';

/**
 * Share a note as a picture: pick a look (Paper, Bold or Clean) as a starting
 * point, change anything, see it live, then Share opens the phone's share sheet.
 * Explicit notes can't be shared this way.
 */
export default function SharePictureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, peopleById } = useData();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const note = entries.find((e) => e.id === id);
  const paper = note ? paperColor(note, settings) : PICTURE_COLORS[2];
  const [o, setO] = useState<PictureOptions | null>(() => (note ? applyLook('paper', note, paper) : null));
  const [busy, setBusy] = useState(false);
  const card = useRef<React.ComponentRef<typeof View>>(null);

  if (!note || !o) {
    return <EmptyState icon="image-outline" title="That note isn't here" body="It may have been deleted, or locked again." />;
  }
  if (note.explicit) {
    return <EmptyState icon="lock-closed-outline" title="Explicit notes stay private" body="They can't be shared as pictures." />;
  }

  const patch = (p: Partial<PictureOptions>) => setO((prev) => (prev ? { ...prev, ...p } : prev));
  const people = linePeople(note);
  const script = people.length > 1;
  const h = PICTURE_H[o.size];
  const previewW = Math.min(width - space.lg * 2, o.size === 'story' ? 270 : 320);
  const scale = previewW / PICTURE_W;

  const share = async () => {
    setBusy(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        notify('Sharing isn’t available here', 'Share pictures from the app on your phone.');
        return;
      }
      // Saved PICTURE_PX pixels wide, whatever the phone's screen density.
      const ratio = PixelRatio.get();
      const uri = await captureRef(card, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: PICTURE_PX / ratio,
        height: (PICTURE_PX * h) / PICTURE_W / ratio,
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share this note' });
    } catch {
      notify('Couldn’t make the picture', 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 110 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        {/* The real picture is drawn full size and shrunk to fit, so what's captured is sharp. */}
        <View style={[styles.preview, { width: previewW, height: h * scale }]}>
          <View style={{ position: 'absolute', left: (previewW - PICTURE_W) / 2, top: (h * scale - h) / 2, transform: [{ scale }] }}>
            <ShareCard note={note} options={o} peopleById={peopleById} viewRef={card} />
          </View>
        </View>

        <SectionTitle style={ui.section}>Look</SectionTitle>
        <View style={styles.wrap}>
          {PICTURE_LOOKS.map((l) => (
            <Chip
              key={l.value}
              label={l.label}
              selected={o.look === l.value}
              onPress={() => setO(applyLook(l.value, note, paper, o))}
            />
          ))}
        </View>
        <Text style={styles.hint}>A starting point. Change anything below.</Text>

        <SectionTitle style={ui.section}>Size</SectionTitle>
        <Segmented<PictureSize>
          value={o.size}
          onChange={(size) => patch({ size })}
          options={[
            { value: 'story', label: 'Story (tall)' },
            { value: 'square', label: 'Square' },
          ]}
        />

        <SectionTitle style={ui.section}>{o.look === 'paper' ? 'Paper colour' : 'Background'}</SectionTitle>
        <View style={styles.wrap}>
          {PICTURE_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => patch({ color: c })}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${c}`}
              accessibilityState={{ selected: o.color === c }}
              hitSlop={4}
              style={[styles.swatch, { backgroundColor: c }, o.color === c && styles.swatchOn]}
            />
          ))}
        </View>

        <SectionTitle style={ui.section}>Text</SectionTitle>
        <Segmented<PictureFont>
          value={o.font}
          onChange={(font) => patch({ font })}
          options={[
            { value: 'sans', label: 'Plain' },
            { value: 'serif', label: 'Serif' },
          ]}
        />
        <View style={[styles.wrap, { marginTop: space.md }]}>
          {script ? (
            people.map((pid) => {
              const on = o.boldPeople.includes(pid);
              return (
                <Chip
                  key={pid}
                  label={`Bold ${peopleById[pid]?.name ?? 'Someone'}`}
                  icon="text-outline"
                  color={peopleById[pid]?.color}
                  selected={on}
                  onPress={() => patch({ boldPeople: on ? o.boldPeople.filter((x) => x !== pid) : [...o.boldPeople, pid] })}
                />
              );
            })
          ) : (
            <Chip label="Bold" icon="text-outline" selected={o.bold} onPress={() => patch({ bold: !o.bold })} />
          )}
          <Chip label="Italics" icon="color-wand-outline" selected={o.italic} onPress={() => patch({ italic: !o.italic })} />
        </View>
        {script ? <Text style={styles.hint}>Bold someone to make their lines stand out.</Text> : null}

        <SectionTitle style={ui.section}>Show</SectionTitle>
        <Card style={ui.card}>
          {note.said ? (
            <SwitchRow icon="calendar-outline" label="The date" value={o.showDate} onChange={(showDate) => patch({ showDate })} />
          ) : null}
          <SwitchRow
            icon="chatbox-ellipses-outline"
            label="Context"
            hint="Edit it for this picture. The note itself doesn't change."
            value={o.showContext}
            onChange={(showContext) => patch({ showContext })}
            last={!o.showContext}
          />
          {o.showContext ? (
            <TextInput
              value={o.context}
              onChangeText={(context) => patch({ context })}
              placeholder="A line about what was going on"
              placeholderTextColor={colors.faint}
              multiline
              maxLength={240}
              style={styles.context}
              accessibilityLabel="Context for this picture"
            />
          ) : null}
        </Card>
      </ScrollView>

      <BottomBar bottom={insets.bottom}>
        <Button
          label={busy ? 'Making the picture…' : 'Share'}
          icon="share-social-outline"
          disabled={busy}
          onPress={share}
          style={{ flex: 1 }}
        />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignSelf: 'center',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontSize: 12.5, color: colors.sub, marginTop: 6 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border },
  swatchOn: { borderWidth: 3, borderColor: colors.accent },
  context: {
    minHeight: 70,
    marginVertical: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.bg,
    textAlignVertical: 'top',
  },
});
