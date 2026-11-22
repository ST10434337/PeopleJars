import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ui } from '@/components/SettingsKit';
import { Card, EmptyState, SectionTitle } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { Secret, SECRETS, SecretShelf, SHELF_TITLE } from '@/lib/secrets';
import { colors, space } from '@/lib/theme';
import { useSecrets } from '@/lib/useSecrets';

const SHELVES: SecretShelf[] = ['egg', 'badge'];

/** The secret cabinet: every secret, found ones named, the rest behind a padlock. Only reachable once one is found. */
export default function SecretCabinet() {
  const { found, count, total } = useSecrets();

  if (count === 0) {
    return <EmptyState icon="lock-closed-outline" title="Nothing to see here" body="Or is there?" />;
  }

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <View style={styles.top}>
        <Ionicons name="key" size={28} color={colors.accent} />
        <Text style={styles.total}>
          {count} of {total} found
        </Text>
        <Text style={styles.lead}>Some things in People Jars only happen if you go looking.</Text>
      </View>

      {SHELVES.map((shelf) => {
        const secrets = SECRETS.filter((s) => s.shelf === shelf);
        const foundHere = secrets.filter((s) => s.id in found).length;
        return (
          <View key={shelf}>
            <SectionTitle style={ui.section}>
              {SHELF_TITLE[shelf]}
              {secrets.length ? ` · ${foundHere} of ${secrets.length}` : ''}
            </SectionTitle>
            <Card style={ui.card}>
              {secrets.length === 0 ? (
                <Text style={[ui.body, styles.emptyShelf]}>Nothing on this shelf yet.</Text>
              ) : (
                secrets.map((s, i) => <SecretRow key={s.id} secret={s} foundAt={found[s.id]} last={i === secrets.length - 1} />)
              )}
            </Card>
          </View>
        );
      })}
    </ScrollView>
  );
}

function SecretRow({ secret, foundAt, last }: { secret: Secret; foundAt: number | undefined; last: boolean }) {
  const isFound = foundAt != null;
  return (
    <View
      style={[styles.row, !last && ui.rowBorder]}
      accessible
      accessibilityLabel={isFound ? `${secret.name}. ${secret.how} Found ${formatDate(foundAt)}.` : 'A secret not found yet'}>
      <View style={[styles.icon, isFound ? styles.iconFound : styles.iconLocked]}>
        <Ionicons name={isFound ? secret.icon : 'lock-closed'} size={22} color={isFound ? colors.accent : colors.faint} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.name, !isFound && { color: colors.faint }]}>{isFound ? secret.name : '???'}</Text>
        <Text style={styles.how}>{isFound ? secret.how : 'Not found yet.'}</Text>
        {isFound ? <Text style={styles.when}>Found {formatDate(foundAt)}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: 4, paddingVertical: space.md },
  total: { fontSize: 22, fontWeight: '800', color: colors.ink },
  lead: { fontSize: 14, color: colors.sub, textAlign: 'center' },
  emptyShelf: { paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  iconFound: { backgroundColor: colors.accentSoft },
  iconLocked: { backgroundColor: '#F1ECE3' },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink },
  how: { fontSize: 13.5, color: colors.sub, lineHeight: 19 },
  when: { fontSize: 12.5, color: colors.faint },
});
