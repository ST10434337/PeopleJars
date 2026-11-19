import React, { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Mood, POTION_COLORS } from '@/lib/jars';
import { colors } from '@/lib/theme';
import type { PotionColor, PotionShape } from '@/lib/types';

const INK = '#2A1E22';
const BONE = '#F4EBDC';
/** The glass jars' edge colour, made solid so the liquid does not show through the outline. */
const GLASS_EDGE = '#87A6B9';
/** The thicker glass ring at the top of the neck. */
const GLASS_COLLAR = '#CEE2E9';
/** The light edge along the top of a cork, as on the jar lids' rim. */
const CORK_RIM = '#D9A46B';
/** The cream of the jar labels. */
const LABEL = '#FFF8E8';

/** A unique id usable inside url(#...) on every platform. */
function useSvgId(prefix: string) {
  return prefix + useId().replace(/[^a-zA-Z0-9_-]/g, '');
}

// ---------------------------------------------------------------------------
// Skull and crossbones: the skull sits in front of cream bones outlined in ink.
// ---------------------------------------------------------------------------

function Skull({ x, y, scale }: { x: number; y: number; scale: number }) {
  const knob = (cx: number, cy: number) => <Circle key={`${cx},${cy}`} cx={cx} cy={cy} r={4.2} fill={BONE} stroke={INK} strokeWidth={1.8} />;
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      {[knob(-25, -12), knob(-21, -16), knob(25, -12), knob(21, -16), knob(-25, 22), knob(-21, 26), knob(25, 22), knob(21, 26)]}
      <Path d="M-22 -13 L22 23 M22 -13 L-22 23" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <Path d="M-22 -13 L22 23 M22 -13 L-22 23" stroke={BONE} strokeWidth={5.4} strokeLinecap="round" />
      <Path
        d="M-15 2 C-15 -19 15 -19 15 2 C15 8 11 10 9 11 L9 18 L-9 18 L-9 11 C-11 10 -15 8 -15 2Z"
        fill={BONE}
        stroke={INK}
        strokeWidth={2.2}
      />
      <Ellipse cx={-6} cy={0} rx={4.6} ry={5.2} fill={INK} />
      <Ellipse cx={6} cy={0} rx={4.6} ry={5.2} fill={INK} />
      <Path d="M0 6 l-2 4 h4z" fill={INK} />
      <Path d="M-4 13 v5 M0 13 v5 M4 13 v5" stroke={INK} strokeWidth={1.5} />
    </G>
  );
}

// ---------------------------------------------------------------------------
// Potion bottles (viewBox 0 0 200 240)
// ---------------------------------------------------------------------------

interface ShapeDef {
  body: string;
  /** The inside of the glass, a little smaller than the outline: the liquid is clipped to this. */
  inner: string;
  /** Where the round part starts and ends, for the liquid level. */
  top: number;
  bottom: number;
  /** The cork's box, so it can be drawn (and popped) on its own. */
  cork: [number, number, number, number];
}

export const POTION_SHAPES: Record<PotionShape, ShapeDef> = {
  flask: {
    body: 'M86 74 V104 C50 114 32 142 32 170 C32 206 62 232 100 232 C138 232 168 206 168 170 C168 142 150 114 114 104 V74 Z',
    inner: 'M88 76 V106 C53 116 35 143 35 170 C35 204 63 229 100 229 C137 229 165 204 165 170 C165 143 147 116 112 106 V76 Z',
    top: 106,
    bottom: 230,
    cork: [80, 26, 40, 42],
  },
  bottle: {
    body: 'M84 80 V94 C84 106 42 112 42 138 V208 C42 222 52 230 66 230 H134 C148 230 158 222 158 208 V138 C158 112 116 106 116 94 V80 Z',
    inner: 'M86 82 V95 C86 108 45 114 45 139 V207 C45 219 54 227 67 227 H133 C146 227 155 219 155 207 V139 C155 114 114 108 114 95 V82 Z',
    top: 112,
    bottom: 229,
    cork: [80, 24, 40, 50],
  },
  labelled: {
    body: 'M84 84 V100 C48 110 34 138 34 166 C34 204 64 232 100 232 C136 232 166 204 166 166 C166 138 152 110 116 100 V84 Z',
    inner: 'M86 86 V102 C51 112 37 139 37 166 C37 202 65 229 100 229 C135 229 163 202 163 166 C163 139 149 112 114 102 V86 Z',
    top: 106,
    bottom: 230,
    cork: [82, 30, 36, 48],
  },
};

export const POTION_SHAPE_LABEL: Record<PotionShape, string> = {
  flask: 'Round flask',
  bottle: 'Shouldered bottle',
  labelled: 'Labelled potion',
};

/** The cork (and wax seal) for a shape, in the bottle's coordinates: the jar lids' two browns. */
export function CorkArt({ shape }: { shape: PotionShape }) {
  const cork = { fill: colors.lid, stroke: colors.lidDark, strokeWidth: 2.5, strokeLinejoin: 'round' as const };
  const rim = { stroke: CORK_RIM, strokeWidth: 2.5, strokeLinecap: 'round' as const };
  if (shape === 'flask') {
    return (
      <G>
        <Path d="M84 30 H116 L112 64 H88 Z" {...cork} />
        <Path d="M88 34 H112" {...rim} />
        <Circle cx={104} cy={44} r={3} fill={colors.lidDark} />
        <Circle cx={94} cy={52} r={2} fill={colors.lidDark} />
        <Circle cx={108} cy={56} r={1.6} fill={colors.lidDark} />
      </G>
    );
  }
  if (shape === 'bottle') {
    return (
      <G>
        <Path d="M84 28 H116 L113 70 H87 Z" {...cork} />
        <Path d="M88 32 H112" {...rim} />
        <Path d="M92 40 l4 6 M104 50 l5 -4 M95 60 l4 -2" stroke={colors.lidDark} strokeWidth={2.5} strokeLinecap="round" />
      </G>
    );
  }
  return (
    <G>
      <Path d="M85 34 H115 L112 74 H88 Z" {...cork} />
      <Path d="M89 38 H111" {...rim} />
      <Circle cx={100} cy={50} r={11} fill="#A8382E" stroke="#7A2219" strokeWidth={2} />
      <Path d="M95 47 h10 M97 53 h6" stroke="#E0857A" strokeWidth={2} strokeLinecap="round" />
    </G>
  );
}

/**
 * The liquid as plain coordinates: a wavy surface at `top`, tipped and shifted by
 * `slosh` (-1..1), and everything below it. Wider than any bottle; the clip trims it.
 */
function liquidPaths(top: number, slosh: number) {
  const dx = slosh * 16;
  const slope = Math.tan((-slosh * 8 * Math.PI) / 180);
  const yAt = (x: number) => top + slope * (x - 100);
  let surface = `M-60 ${yAt(-60).toFixed(1)}`;
  for (let i = 0, x = -60; x < 260; x += 50, i++) {
    const cx = x + 25;
    const bump = i % 2 === 0 ? -8 : 8;
    surface += ` Q${(cx + dx).toFixed(1)} ${(yAt(cx) + bump).toFixed(1)} ${(x + 50 + dx).toFixed(1)} ${yAt(x + 50).toFixed(1)}`;
  }
  const body = `${surface} L260 320 L-60 320 Z`;
  const bubbles: [number, number, number][] = [
    [72 + dx, yAt(72) + 28, 5],
    [130 + dx, yAt(130) + 46, 3.5],
    [108 + dx, yAt(108) + 16, 2.5],
    [86 + dx, yAt(86) + 60, 3],
  ];
  return { surface, body, bubbles };
}

/**
 * A potion bottle with liquid at `fill` (0..1). `slosh` (-1..1) tips the liquid's surface.
 * The cork can be left out so the caller can draw it separately and pop it off.
 */
export function PotionArt({
  shape,
  color,
  fill,
  slosh = 0,
  width,
  withCork = true,
}: {
  shape: PotionShape;
  color: PotionColor;
  fill: number;
  slosh?: number;
  width: number;
  withCork?: boolean;
}) {
  // The shape is part of the clip's id: Android keeps a clip by its id and does not notice its
  // outline changing, so reusing one id across shapes cut the liquid to the previous bottle.
  const clip = `${useSvgId('potion')}${shape}`;
  const def = POTION_SHAPES[shape];
  const c = POTION_COLORS[color];
  const level = fill <= 0 ? 0.03 : Math.max(0.07, Math.min(1, fill));
  const top = def.bottom - level * (def.bottom - def.top);
  const { surface, body: liquidBody, bubbles } = liquidPaths(top, slosh);
  const clipRef = `url(#${clip})`;
  const collar = { fill: GLASS_COLLAR, stroke: GLASS_EDGE, strokeWidth: 2.5 };

  return (
    <Svg key={shape} width={width} height={(width * 240) / 200} viewBox="0 0 200 240">
      <Defs>
        <ClipPath id={clip}>
          <Path d={def.inner} />
        </ClipPath>
      </Defs>
      <Path d={def.body} fill={colors.glass} />
      {/* No transforms inside the clip: Android moves the clip along with them, so the slosh is baked into the numbers. */}
      <Path d={liquidBody} fill={c.liquid} clipPath={clipRef} />
      <Path d={surface} fill="none" stroke={c.surface} strokeWidth={5} clipPath={clipRef} />
      {bubbles.map((b, i) => (
        <Circle key={i} cx={b[0]} cy={b[1]} r={b[2]} fill="#FFFFFF" opacity={0.33} clipPath={clipRef} />
      ))}
      <Path d={def.body} fill="none" stroke={GLASS_EDGE} strokeWidth={3.4} strokeLinejoin="round" />

      {shape === 'flask' ? (
        <G>
          <Path d="M52 140 C46 156 46 176 52 192" stroke="#FFFFFF" strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.6} />
          {/* A black sticker on the glass behind the skull. */}
          <Circle cx={100} cy={172} r={38} fill="#3A2A30" stroke={INK} strokeWidth={2.5} />
          <Skull x={100} y={168} scale={1.1} />
          <Rect x={80} y={64} width={40} height={12} rx={4} {...collar} />
        </G>
      ) : null}

      {shape === 'bottle' ? (
        <G>
          <Path d="M56 140 V200" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" opacity={0.6} />
          <Skull x={100} y={176} scale={1.25} />
          <Rect x={76} y={70} width={48} height={14} rx={7} {...collar} />
        </G>
      ) : null}

      {shape === 'labelled' ? (
        <G>
          <Path d="M52 126 Q46 134 45 142" stroke="#FFFFFF" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.6} />
          <Path d="M84 90 q16 8 32 0" stroke={colors.lidDark} strokeWidth={3} fill="none" />
          <Path d="M116 90 q10 6 8 18" stroke={colors.lidDark} strokeWidth={2.5} fill="none" />
          <Path d="M118 106 l12 4 -4 12 -12 -4z" fill={LABEL} stroke={INK} strokeWidth={1.8} />
          <Rect x={80} y={74} width={40} height={14} rx={5} {...collar} />
          <Path d="M34 148 Q100 140 166 148 L166 190 Q100 182 34 190Z" fill={LABEL} stroke={INK} strokeWidth={2.5} />
          <Skull x={58} y={166} scale={0.6} />
          <SvgText x={116} y={173} textAnchor="middle" fontSize={17} fontWeight="bold" fill={INK} fontFamily="serif">
            EXPLICIT
          </SvgText>
        </G>
      ) : null}

      {withCork ? <CorkArt shape={shape} /> : null}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Mood faces for the jokes jar (drawn in a 48 x 48 box around 0,0)
// ---------------------------------------------------------------------------

export function MoodFace({ mood, size }: { mood: Mood; size: number }) {
  const line = { stroke: INK, strokeWidth: 2.4, fill: 'none', strokeLinecap: 'round' as const };
  const dots = (
    <G>
      <Circle cx={-7} cy={-5} r={2.3} fill={INK} />
      <Circle cx={7} cy={-5} r={2.3} fill={INK} />
    </G>
  );
  const shut = <Path d="M-10 -4 q3 -5 6 0 M4 -4 q3 -5 6 0" {...line} />;
  const open = (
    <G>
      <Path d="M-9 3 h18 q0 11 -9 11 q-9 0 -9 -11z" fill={INK} />
      <Path d="M-5 11 q5 -4 10 0 q-5 3 -10 0z" fill="#E0566B" />
    </G>
  );
  const tears = <Path d="M-13 -2 q-5 7 0 10 q5 -3 0 -10z M13 -2 q-5 7 0 10 q5 -3 0 -10z" fill="#6FB7F2" />;

  let eyes: React.ReactNode = dots;
  let mouth: React.ReactNode = null;
  let rotate = 0;
  switch (mood) {
    case 'frown':
      eyes = (
        <G>
          {dots}
          <Path d="M-11 -10 l5 -2 M11 -10 l-5 -2" {...line} />
        </G>
      );
      mouth = <Path d="M-8 11 q8 -9 16 0" {...line} />;
      break;
    case 'sad':
      mouth = <Path d="M-6 10 q6 -5 12 0" {...line} />;
      break;
    case 'confused':
      mouth = <Path d="M-7 9 q3.5 -3 7 0 t7 -2" {...line} />;
      break;
    case 'meh':
      mouth = <Path d="M-7 10 L7 6" {...line} />;
      break;
    case 'flat':
      mouth = <Path d="M-7 8 h14" {...line} />;
      break;
    case 'smirk':
      eyes = (
        <G>
          <Path d="M-10 -6 h6 M4 -6 h6" {...line} />
          <Circle cx={-5} cy={-4} r={1.8} fill={INK} />
          <Circle cx={9} cy={-4} r={1.8} fill={INK} />
        </G>
      );
      mouth = <Path d="M-6 8 h7 q4 0 6 -4" {...line} />;
      break;
    case 'smile':
    case 'upside':
      mouth = <Path d="M-7 5 q7 7 14 0" {...line} />;
      if (mood === 'upside') rotate = 180;
      break;
    case 'grin':
      mouth = open;
      break;
    case 'bigeyes':
      eyes = (
        <G>
          <Ellipse cx={-7} cy={-6} rx={2.6} ry={3.8} fill={INK} />
          <Ellipse cx={7} cy={-6} rx={2.6} ry={3.8} fill={INK} />
        </G>
      );
      mouth = open;
      break;
    case 'happy':
      eyes = shut;
      mouth = open;
      break;
    case 'squint':
      eyes = <Path d="M-10 -9 l5 3 l-5 3 M10 -9 l-5 3 l5 3" {...line} />;
      mouth = open;
      break;
    case 'teeth':
      eyes = shut;
      mouth = (
        <G>
          <Rect x={-10} y={3} width={20} height={9} rx={4} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
          <Path d="M-10 7.5 h20 M-3 3 v9 M3 3 v9" stroke={INK} strokeWidth={1.2} />
        </G>
      );
      break;
    case 'tongue':
      eyes = (
        <G>
          <Circle cx={-7} cy={-5} r={2.3} fill={INK} />
          <Path d="M4 -5 q3 -3 6 0" {...line} />
        </G>
      );
      mouth = (
        <G>
          <Path d="M-8 4 q8 9 16 0" {...line} />
          <Path d="M1 7 q0 8 4 8 q4 0 3 -9z" fill="#E0566B" stroke={INK} strokeWidth={1.5} />
        </G>
      );
      break;
    case 'tears':
    case 'rofl':
      eyes = shut;
      mouth = (
        <G>
          {open}
          {tears}
        </G>
      );
      if (mood === 'rofl') rotate = -30;
      break;
  }

  return (
    <Svg width={size} height={size} viewBox="-24 -24 48 48">
      <G transform={`rotate(${rotate})`}>
        <Circle r={20} fill="#FFC93C" stroke="#D69A12" strokeWidth={2} />
        {eyes}
        {mouth}
      </G>
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Light bulb for the facts jar: off at 0, brighter and with longer rays as it fills.
// Drawn in a 160 x 140 box so the rays can reach past the label.
// ---------------------------------------------------------------------------

export const BULB_BOX = { width: 160, height: 140 };

export function BulbArt({ level }: { level: number }) {
  const p = Math.max(0, Math.min(1, level));
  const lit = p > 0;
  // Pale grey when off, warming to a strong yellow.
  const glass = lit ? `hsl(48, 100%, ${Math.round(90 - p * 32)}%)` : '#E8EEF0';
  const rays: React.ReactNode[] = [];
  if (p > 0.15) {
    const len = 6 + p * 22;
    for (let a = 0; a < 10; a++) {
      const an = -Math.PI / 2 + ((a - 4.5) * Math.PI) / 6.5;
      const x1 = 80 + Math.cos(an) * 30;
      const y1 = 58 + Math.sin(an) * 30;
      rays.push(
        <Path
          key={a}
          d={`M${x1} ${y1} l${Math.cos(an) * len} ${Math.sin(an) * len}`}
          stroke="#E8A800"
          strokeWidth={4}
          strokeLinecap="round"
          opacity={0.35 + p * 0.65}
        />,
      );
    }
  }
  return (
    <Svg width={BULB_BOX.width} height={BULB_BOX.height} viewBox="0 0 160 140">
      {rays}
      {lit ? <Circle cx={80} cy={58} r={22 + p * 8} fill="#FFE27A" opacity={0.25 + p * 0.3} /> : null}
      <Path
        d="M80 34 C66 34 58 44 58 56 C58 66 64 71 68 77 C70 80 70 83 70 86 H90 C90 83 90 80 92 77 C96 71 102 66 102 56 C102 44 94 34 80 34 Z"
        fill={glass}
        stroke="#8A7A50"
        strokeWidth={2.5}
      />
      <Path d="M73 70 l4 -9 l3 8 l3 -8 l4 9" stroke="#8A7A50" strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Rect x={69} y={86} width={22} height={6} rx={2} fill="#9AA3A8" stroke="#6B7378" strokeWidth={1.5} />
      <Rect x={70} y={92} width={20} height={6} rx={2} fill="#9AA3A8" stroke="#6B7378" strokeWidth={1.5} />
      <Path d="M74 98 h12 l-3 5 h-6 z" fill="#6B7378" />
      {lit ? <Path d="M68 48 q4 -8 12 -9" stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.8} /> : null}
    </Svg>
  );
}
