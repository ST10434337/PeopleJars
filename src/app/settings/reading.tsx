import React from 'react';
import { ScrollView, Text } from 'react-native';

import { SwitchRow, ui } from '@/components/SettingsKit';
import { Card, SectionTitle } from '@/components/ui';
import { useActions, useSettings } from '@/lib/store';

/** What a note shows straight away, in the jar's pop-up and the note viewer. The rest waits for Reveal. */
export default function ReadingSettings() {
  const settings = useSettings();
  const { updateSettings } = useActions();

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <SectionTitle>Show straight away</SectionTitle>
      <Card style={ui.card}>
        <Text style={ui.body}>
          For notes from the jar and in the note viewer. Anything switched off stays hidden until you tap Reveal.
        </Text>
        <SwitchRow
          icon="person-outline"
          label="Who said it"
          hint={settings.readShowWho ? 'Names show with the note.' : 'Guess who first, then tap Reveal.'}
          value={settings.readShowWho}
          onChange={(v) => updateSettings({ readShowWho: v })}
        />
        <SwitchRow
          icon="calendar-outline"
          label="The date"
          value={settings.jarShowDate}
          onChange={(v) => updateSettings({ jarShowDate: v })}
        />
        <SwitchRow
          icon="time-outline"
          label="The time"
          hint={settings.jarShowTime ? 'Shows with the date, on notes that have one.' : 'Times are never shown.'}
          value={settings.jarShowTime}
          onChange={(v) => updateSettings({ jarShowTime: v })}
        />
        <SwitchRow
          icon="chatbox-ellipses-outline"
          label="The context"
          hint="What was going on, and who else it's related to."
          value={settings.readShowContext}
          onChange={(v) => updateSettings({ readShowContext: v })}
          last
        />
      </Card>
    </ScrollView>
  );
}
