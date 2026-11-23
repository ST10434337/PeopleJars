import React from 'react';
import { Image, StyleSheet, Text, TextStyle, View } from 'react-native';

import { punchlineIndex } from '@/lib/model';
import { formatSaidPlain } from '@/lib/said';
import { fitFontSize, isBoldLine, linePeople, PICTURE_H, PICTURE_W, PictureOptions, SERIF } from '@/lib/sharePicture';
import { Entry, Person, QuoteLine } from '@/lib/types';

import { quoted } from './EntryCard';

const INK = '#2B2233';
const SUB = 'rgba(43,34,51,0.72)';
const ACCENT = '#D9622B';
const CREAM = '#FBF6EC';
const ICON = require('../../assets/icon.png');

/**
 * A note drawn as a picture to share: People Jars at the top, the words in the
 * middle, then who said it, the date and (if chosen) the context. Always uses
 * real names: a friend seeing the picture doesn't know who "Me" is.
 * Drawn at PICTURE_W × PICTURE_H; `viewRef` is what gets captured.
 */
export function ShareCard({
  note,
  options: o,
  peopleById,
  viewRef,
}: {
  note: Entry;
  options: PictureOptions;
  peopleById: Record<string, Person>;
  viewRef?: React.Ref<React.ComponentRef<typeof View>>;
}) {
  const name = (id: string | null) => (id ? (peopleById[id]?.name ?? 'Someone') : 'Someone');
  const script = linePeople(note).length > 1;
  const chars = note.lines.reduce((n, l) => n + l.text.length + (l.character?.length ?? 0), 0);
  const size = fitFontSize(chars, o);
  const square = o.size === 'square';

  const textBase: TextStyle = {
    color: INK,
    fontSize: size,
    lineHeight: Math.round(size * 1.32),
    fontFamily: o.font === 'serif' ? SERIF : undefined,
  };
  const styleFor = (personId: string | null): TextStyle => ({
    ...textBase,
    fontWeight: isBoldLine(o, personId, script) ? '800' : '400',
    fontStyle: o.italic ? 'italic' : 'normal',
  });

  const punch = punchlineIndex(note);
  const renderLine = (l: QuoteLine, i: number) => {
    const gapBefore = punch > 0 && i === punch ? { marginTop: size * 0.6 } : null;
    if (note.type === 'joke') {
      const character = (l.character ?? '').trim();
      return (
        <Text key={l.id} style={[styleFor(null), gapBefore]}>
          {character ? `${character}: ${quoted(l)}` : l.text}
        </Text>
      );
    }
    if (note.type === 'fact') {
      return (
        <Text key={l.id} style={styleFor(null)}>
          {l.text}
        </Text>
      );
    }
    return (
      <Text key={l.id} style={styleFor(l.personId)}>
        {script ? <Text style={{ fontWeight: '800', fontStyle: 'normal' }}>{name(l.personId)}: </Text> : null}
        {quoted(l)}
      </Text>
    );
  };

  // Who: a single person's quote, a joke's teller. A script quote names everyone in its lines; a fact names them at the top.
  const who =
    note.type === 'joke'
      ? `told by ${name(note.ownerId)}`
      : note.type === 'quote' && !script
        ? name(note.lines[0]?.personId ?? null)
        : '';
  const date = o.showDate && note.said ? formatSaidPlain(note.said) : '';
  const context = o.showContext ? o.context.trim() : '';
  const metaSize = square ? 12.5 : 14;

  const kicker =
    note.type === 'fact' ? <Text style={[styles.kicker, { fontSize: metaSize - 1.5 }]}>A FACT ABOUT {name(note.ownerId).toUpperCase()}</Text> : null;
  const words = <View style={{ gap: size * 0.35 }}>{note.lines.map(renderLine)}</View>;
  const meta = (
    <View style={{ gap: 4 }}>
      {who || date ? (
        <Text style={{ color: SUB, fontSize: metaSize, fontFamily: o.font === 'serif' ? SERIF : undefined }}>
          {who ? <Text style={{ color: INK, fontWeight: '800' }}>{o.look === 'bold' ? who : `— ${who}`}</Text> : null}
          {who && date ? '  ·  ' : ''}
          {date}
        </Text>
      ) : null}
      {context ? (
        <Text style={{ color: SUB, fontSize: metaSize - 0.5, lineHeight: (metaSize - 0.5) * 1.4, fontStyle: 'italic' }}>{context}</Text>
      ) : null}
    </View>
  );

  const brand = (align: 'center' | 'flex-start', color = INK) => (
    <View style={[styles.brand, { justifyContent: align }]}>
      <Image source={ICON} style={styles.icon} />
      <Text style={[styles.brandText, { color }]}>PEOPLE JARS</Text>
    </View>
  );

  const frame = { width: PICTURE_W, height: PICTURE_H[o.size] };
  const pad = square ? 22 : 30;

  if (o.look === 'bold') {
    return (
      <View ref={viewRef} collapsable={false} style={[frame, styles.col, { backgroundColor: o.color, padding: pad }]}>
        {brand('flex-start')}
        <View style={{ gap: 6 }}>
          {kicker}
          <Text style={[styles.mark, { fontSize: size * 2.4, lineHeight: size * 1.7 }]}>“</Text>
          {words}
        </View>
        {meta}
      </View>
    );
  }

  if (o.look === 'clean') {
    return (
      <View ref={viewRef} collapsable={false} style={[frame, styles.col, { backgroundColor: o.color, padding: pad }]}>
        {brand('center', ACCENT)}
        <View style={{ gap: 14 }}>
          {kicker}
          {words}
          <View style={styles.rule} />
          {meta}
        </View>
        <View style={{ height: 22 }} />
      </View>
    );
  }

  // Paper: the note on its own coloured paper, on the app's cream.
  return (
    <View ref={viewRef} collapsable={false} style={[frame, styles.col, { backgroundColor: CREAM, padding: square ? 18 : 26 }]}>
      {brand('center')}
      <View style={[styles.paper, { backgroundColor: o.color, padding: square ? 18 : 24 }]}>
        {kicker}
        {words}
        {meta}
      </View>
      <View style={{ height: 22 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  col: { justifyContent: 'space-between', overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 22, height: 22, borderRadius: 6 },
  brandText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.6 },
  paper: {
    borderRadius: 16,
    gap: 14,
    transform: [{ rotate: '-1.5deg' }],
    shadowColor: INK,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  mark: { color: INK, opacity: 0.3, fontWeight: '800' },
  kicker: { color: SUB, fontWeight: '800', letterSpacing: 1 },
  rule: { width: 34, height: 3, borderRadius: 2, backgroundColor: ACCENT },
});
