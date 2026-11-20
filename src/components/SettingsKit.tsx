import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useLock } from '@/lib/store';
import { colors, space } from '@/lib/theme';

import { PasscodeModal } from './PasscodeModal';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
type PassMode = 'unlock' | 'set' | 'change' | 'remove';

/**
 * Passcode prompts for settings pages. `guarded(action)` runs the action straight
 * away when unlocked (or with no passcode), otherwise asks for the passcode first.
 * Render `modal` somewhere on the page.
 */
export function useGuard() {
  const { hasPasscode, unlocked } = useLock();
  const [mode, setMode] = useState<PassMode | null>(null);
  const [after, setAfter] = useState<(() => void) | null>(null);

  const ask = useCallback((m: PassMode, then?: () => void) => {
    setAfter(() => then ?? null);
    setMode(m);
  }, []);

  const guarded = useCallback(
    (action: () => void) => {
      if (!hasPasscode || unlocked) action();
      else ask('unlock', action);
    },
    [hasPasscode, unlocked, ask],
  );

  const modal = (
    <PasscodeModal
      visible={mode !== null}
      mode={mode ?? 'unlock'}
      onClose={() => {
        setMode(null);
        setAfter(null);
      }}
      onDone={() => {
        const run = after;
        setAfter(null);
        run?.();
      }}
    />
  );

  return { guarded, ask, modal };
}

/** A row that opens something. `disabled` greys it out, e.g. for something not built yet. */
export function Row({
  icon,
  label,
  hint,
  onPress,
  danger,
  disabled,
  last,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress?: () => void;
  danger?: boolean;
  disabled?: boolean;
  last?: boolean;
}) {
  const tint = danger ? colors.explicit : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [ui.row, !last && ui.rowBorder, disabled && { opacity: 0.45 }, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={20} color={danger ? colors.explicit : colors.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[ui.rowLabel, { color: tint }]}>{label}</Text>
        {hint ? <Text style={ui.rowHint}>{hint}</Text> : null}
      </View>
      {disabled ? null : <Ionicons name="chevron-forward" size={18} color={colors.faint} />}
    </Pressable>
  );
}

/** A row with an on/off switch. */
export function SwitchRow({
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
    <View style={[ui.row, !last && ui.rowBorder, disabled && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <View style={{ flex: 1 }}>
        <Text style={ui.rowLabel}>{label}</Text>
        {hint ? <Text style={ui.rowHint}>{hint}</Text> : null}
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

/** A round − / + button. */
export function StepButton({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [ui.step, disabled && { opacity: 0.3 }, pressed && { backgroundColor: colors.accentSoft }]}>
      <Ionicons name={icon} size={18} color={colors.accent} />
    </Pressable>
  );
}

export const ui = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 48 },
  section: { marginTop: space.xl },
  card: { paddingVertical: 4 },
  body: { fontSize: 14, color: colors.sub, lineHeight: 20, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 16, fontWeight: '700', color: colors.ink },
  rowHint: { fontSize: 13, color: colors.sub, marginTop: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  inlineLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  step: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  about: { textAlign: 'center', color: colors.sub, fontSize: 13, lineHeight: 19, marginTop: space.xl },
});
