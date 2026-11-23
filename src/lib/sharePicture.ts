import { Platform } from 'react-native';

import { noteColors } from './theme';
import type { Entry } from './types';

/**
 * Sharing a note as a picture: the options the person can change, and the
 * three presets (Paper, Bold, Clean) that set them all at once as a starting point.
 */

/** How the picture is laid out. */
export type PictureLook = 'paper' | 'bold' | 'clean';
export type PictureSize = 'story' | 'square';
export type PictureFont = 'sans' | 'serif';

export interface PictureOptions {
  look: PictureLook;
  size: PictureSize;
  /** Paper: the note's colour. Bold and Clean: the background. */
  color: string;
  font: PictureFont;
  italic: boolean;
  /** Bold lines: every line, or (for a quote with several people) only the lines by these people. */
  bold: boolean;
  boldPeople: string[];
  showDate: boolean;
  showContext: boolean;
  /** The context as it appears on this picture only. Editing it never changes the note. */
  context: string;
}

export const PICTURE_LOOKS: { value: PictureLook; label: string }[] = [
  { value: 'paper', label: 'Paper' },
  { value: 'bold', label: 'Bold' },
  { value: 'clean', label: 'Clean' },
];

/** White, the app's cream, then the note colours. All light, so the dark text always reads. */
export const PICTURE_COLORS = ['#FFFFFF', '#FBF6EC', ...noteColors];

/** The picture is drawn at this size (in points), then saved 1080 pixels wide. */
export const PICTURE_W = 360;
export const PICTURE_H: Record<PictureSize, number> = { story: 640, square: 360 };
export const PICTURE_PX = 1080;

export const SERIF = Platform.select({ android: 'serif', ios: 'Georgia', default: 'Georgia, "Times New Roman", serif' });

/** Everyone who said a line, in order of first line: more than one means a "script" quote. */
export function linePeople(note: Entry): string[] {
  if (note.type !== 'quote') return [];
  return [...new Set(note.lines.map((l) => l.personId).filter((id): id is string => !!id))];
}

/** A preset's options for this note. Keeps the size, date and context choices already made. */
export function applyLook(look: PictureLook, note: Entry, paper: string, keep?: Partial<PictureOptions>): PictureOptions {
  const people = linePeople(note);
  const base = {
    size: keep?.size ?? 'story',
    showDate: keep?.showDate ?? true,
    showContext: keep?.showContext ?? false,
    context: keep?.context ?? note.context,
  } as const;
  if (look === 'clean') return { ...base, look, color: '#FFFFFF', font: 'serif', italic: true, bold: false, boldPeople: [] };
  // Paper and Bold both use the note's own paper colour, as in the viewer.
  return { ...base, look, color: paper, font: 'sans', italic: false, bold: true, boldPeople: people };
}

/** Whether a line is drawn bold. */
export function isBoldLine(o: PictureOptions, personId: string | null, script: boolean): boolean {
  if (!script) return o.bold;
  return !!personId && o.boldPeople.includes(personId);
}

/** A font size that fits the words: big for a one-liner, smaller as it grows. */
export function fitFontSize(chars: number, o: Pick<PictureOptions, 'look' | 'size'>): number {
  const big = o.look === 'bold' ? 1.25 : 1;
  const room = o.size === 'story' ? 1 : 0.8;
  const base = chars <= 50 ? 30 : chars <= 100 ? 25 : chars <= 180 ? 21 : chars <= 300 ? 18 : chars <= 480 ? 15 : 13;
  return Math.round(base * big * room);
}
