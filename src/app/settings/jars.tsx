import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { POTION_SHAPE_LABEL, PotionArt } from '@/components/JarArt';
import { StepButton, SwitchRow, ui } from '@/components/SettingsKit';
import { Card, SectionTitle, Segmented } from '@/components/ui';
import { JAR_BASE, JAR_MAX, JAR_SCALES, JAR_TITLE, jarCapacity, POTION_COLORS, UNLOCK_AT } from '@/lib/jars';
import { useActions, useSettings } from '@/lib/store';
import { colors } from '@/lib/theme';
import { GlassJarKind, JarKind, LidStyle, PotionColor, PotionShape } from '@/lib/types';

const SHAPES: PotionShape[] = ['bottle', 'flask', 'labelled'];
const SIZED: JarKind[] = ['normal', 'jokes', 'facts', 'explicit'];

export default function JarSettings() {
  const settings = useSettings();
  const { updateSettings } = useActions();
  const glassJars: GlassJarKind[] = ['normal', ...(settings.jokesJar ? ['jokes' as const] : []), ...(settings.factsJar ? ['facts' as const] : [])];

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <SectionTitle>What goes in</SectionTitle>
      <Card style={ui.card}>
        <Text style={ui.body}>Quotes always go in the jar. Choose what else goes in, and which extra jars to swipe to.</Text>
        <SwitchRow
          icon="happy-outline"
          label="Show jokes in the jars"
          hint="In the normal jar and the explicit jar"
          value={settings.jarShowJokes}
          onChange={(v) => updateSettings({ jarShowJokes: v })}
        />
        <SwitchRow
          icon="bulb-outline"
          label="Show facts in the jars"
          hint="In the normal jar and the explicit jar"
          value={settings.jarShowFacts}
          onChange={(v) => updateSettings({ jarShowFacts: v })}
        />
        <SwitchRow
          icon="albums-outline"
          label="Jokes jar"
          hint="Only jokes, with a face that cheers up as it fills"
          value={settings.jokesJar}
          onChange={(v) => updateSettings({ jokesJar: v })}
        />
        <SwitchRow
          icon="albums-outline"
          label="Facts jar"
          hint="Only facts, with a bulb that lights up as it fills"
          value={settings.factsJar}
          onChange={(v) => updateSettings({ factsJar: v })}
        />
        <SwitchRow
          icon="skull-outline"
          label="Explicit notes in all jars too"
          hint={
            settings.explicitInAllJars
              ? 'While unlocked, every jar can also give out its own [E] notes.'
              : '[E] notes only come out of the explicit jar.'
          }
          value={settings.explicitInAllJars}
          onChange={(v) => updateSettings({ explicitInAllJars: v })}
          last
        />
      </Card>

      <SectionTitle style={ui.section}>Drawing a note</SectionTitle>
      <Card style={ui.card}>
        <SwitchRow
          icon="phone-portrait-outline"
          label="Shake the phone to draw"
          hint={
            settings.jarShake
              ? 'Shaking the phone draws a note, like the Shake button.'
              : 'Only the Shake button draws a note. Shaking the phone does nothing.'
          }
          value={settings.jarShake}
          onChange={(v) => updateSettings({ jarShake: v })}
          last
        />
      </Card>

      <SectionTitle style={ui.section}>How they look</SectionTitle>
      <Card style={ui.card}>
        <View style={[ui.inline, ui.rowBorder]}>
          <Text style={ui.inlineLabel}>Potion colour</Text>
          <View style={styles.swatches}>
            {(Object.keys(POTION_COLORS) as PotionColor[]).map((c) => (
              <Pressable
                key={c}
                onPress={() => updateSettings({ potionColor: c })}
                accessibilityRole="button"
                accessibilityLabel={`${POTION_COLORS[c].label} potion`}
                accessibilityState={{ selected: settings.potionColor === c }}
                hitSlop={4}
                style={[styles.swatch, { backgroundColor: POTION_COLORS[c].liquid }, settings.potionColor === c && styles.swatchOn]}
              />
            ))}
          </View>
        </View>
        {glassJars.map((k) => (
          <View key={k} style={[styles.lidRow, ui.rowBorder]}>
            <Text style={ui.inlineLabel}>{k === 'normal' ? 'Jar lid' : `${JAR_TITLE[k]} lid`}</Text>
            <Segmented<LidStyle>
              style={{ width: 230 }}
              value={settings.lids[k]}
              onChange={(v) => updateSettings({ lids: { ...settings.lids, [k]: v } })}
              options={[
                { value: 'plain', label: 'Plain' },
                { value: 'grooved', label: 'Grooved' },
                { value: 'screw', label: 'Screw' },
              ]}
            />
          </View>
        ))}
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
          last
        />
      </Card>

      {settings.jarSizesUnlocked ? (
        <>
          <SectionTitle style={ui.section}>Jar sizes · unlocked at {UNLOCK_AT} notes</SectionTitle>
          <Card style={ui.card}>
            <Text style={ui.body}>
              Make a jar hold more before it looks full. Bigger jars also slow down the jokes face and the facts bulb.
            </Text>
            {SIZED.map((k) => {
              const scale = settings.jarScale[k] || 1;
              const i = Math.max(0, JAR_SCALES.findIndex((s) => s >= scale));
              const cap = jarCapacity(k, settings);
              const setScale = (s: number) => updateSettings({ jarScale: { ...settings.jarScale, [k]: s } });
              return (
                <View key={k} style={[ui.row, ui.rowBorder]}>
                  <View style={{ flex: 1 }}>
                    <Text style={ui.rowLabel}>{JAR_TITLE[k]}</Text>
                    <Text style={ui.rowHint}>
                      Full at {cap.toLocaleString()} {k === 'jokes' ? 'jokes' : k === 'facts' ? 'facts' : 'notes'}
                      {scale > 1 ? ` (normally ${JAR_BASE[k]})` : ''}
                    </Text>
                  </View>
                  <StepButton icon="remove" label={`Smaller ${JAR_TITLE[k]}`} disabled={i === 0} onPress={() => setScale(JAR_SCALES[i - 1])} />
                  <Text style={styles.scale}>×{scale}</Text>
                  <StepButton
                    icon="add"
                    label={`Bigger ${JAR_TITLE[k]}`}
                    disabled={i >= JAR_SCALES.length - 1 || cap >= JAR_MAX}
                    onPress={() => setScale(JAR_SCALES[i + 1])}
                  />
                </View>
              );
            })}
            <Text style={[ui.rowLabel, { marginTop: 14 }]}>Potion bottle</Text>
            <View style={styles.shapes}>
              {SHAPES.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => updateSettings({ potionShape: s })}
                  accessibilityRole="button"
                  accessibilityLabel={POTION_SHAPE_LABEL[s]}
                  accessibilityState={{ selected: settings.potionShape === s }}
                  style={[styles.shape, settings.potionShape === s && styles.shapeOn]}>
                  <PotionArt shape={s} color={settings.potionColor} fill={0.6} width={72} />
                  <Text style={styles.shapeLabel} numberOfLines={2}>
                    {POTION_SHAPE_LABEL[s]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lidRow: { gap: 8, paddingVertical: 12 },
  swatches: { flexDirection: 'row', gap: 10 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.ink },
  scale: { minWidth: 40, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.ink },
  shapes: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  shape: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
  },
  shapeOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  shapeLabel: { fontSize: 12, fontWeight: '700', color: colors.ink, textAlign: 'center', marginTop: 4 },
});
