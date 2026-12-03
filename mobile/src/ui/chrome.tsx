import { addCalendarDays, dateStripDays, dayChipLabel, formatUpdated, type LeagueFilter, type SeasonOption } from '@tulospalvelu/shared';
import { createElement } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme, type } from '../theme';

function chipTestId(date: string, today: string): string | undefined {
  if (date === addCalendarDays(today, -1)) return 'date-eilen';
  if (date === today) return 'date-tanaan';
  if (date === addCalendarDays(today, 1)) return 'date-huomenna';
  return undefined;
}

export function DateSwitch({
  value,
  today,
  onChange,
}: {
  value: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const days = dateStripDays(value, 7);
  return (
    <View style={styles.dateBlock}>
      <View style={styles.dateNav}>
        <Pressable testID="date-prev" accessibilityRole="button" accessibilityLabel="Edellinen päivä" onPress={() => onChange(addCalendarDays(value, -1))} style={styles.navBtn}>
          <Text style={styles.navText}>Edellinen</Text>
        </Pressable>
        <Pressable testID="date-next" accessibilityRole="button" accessibilityLabel="Seuraava päivä" onPress={() => onChange(addCalendarDays(value, 1))} style={styles.navBtn}>
          <Text style={styles.navText}>Seuraava</Text>
        </Pressable>
        {value !== today ? (
          <Pressable accessibilityRole="button" onPress={() => onChange(today)} style={styles.navBtn}>
            <Text style={styles.navText}>Tänään</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {days.map((date) => {
          const selected = date === value;
          return (
            <Pressable
              key={date}
              testID={chipTestId(date, today)}
              accessibilityRole="button"
              onPress={() => onChange(date)}
              style={[styles.day, selected && styles.dayOn]}
            >
              <Text style={[styles.dayText, selected && styles.dayTextOn]}>{dayChipLabel(date, today)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {Platform.OS === 'web'
        ? createElement('input', {
            type: 'date',
            value,
            'aria-label': 'Valitse päivä',
            'data-testid': 'date-picker',
            onChange: (event: { target: { value: string } }) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) onChange(event.target.value);
            },
            style: {
              background: theme.pill,
              color: theme.text,
              border: `1px solid ${theme.line}`,
              borderRadius: 12,
              padding: '8px 12px',
              fontSize: 14,
            },
          })
        : null}
    </View>
  );
}

export function LeagueFilter({ value, onChange }: { value: LeagueFilter; onChange: (value: LeagueFilter) => void }) {
  const options: { id: LeagueFilter; label: string }[] = [
    { id: 'all', label: 'Kaikki' },
    { id: 'liiga', label: 'Liiga' },
    { id: 'nhl', label: 'NHL' },
  ];
  return (
    <View style={styles.switch}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            testID={`league-filter-${option.id}`}
            accessibilityRole="button"
            onPress={() => onChange(option.id)}
            style={[styles.pill, selected && styles.pillOn]}
          >
            <Text style={[styles.pillText, selected && styles.pillTextOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SeasonBar({
  seasons,
  value,
  onChange,
}: {
  seasons: SeasonOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (!seasons.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {seasons.map((season) => {
        const selected = season.id === value;
        return (
          <Pressable
            key={season.id}
            accessibilityRole="button"
            onPress={() => onChange(season.id)}
            style={[styles.day, selected && styles.dayOn]}
          >
            <Text style={[styles.dayText, selected && styles.dayTextOn]}>{season.current ? `${season.label} nyt` : season.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function FilterChip({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable testID="live-filter" accessibilityRole="button" onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>Vain live</Text>
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={[type.section, styles.section]}>{children}</Text>;
}

export function StatusBlock({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.status}>
      <Text style={styles.statusTitle}>{title}</Text>
      {body ? <Text style={styles.statusBody}>{body}</Text> : null}
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.retry}>
          <Text style={styles.retryText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingBlock({ label = 'Haetaan otteluita' }: { label?: string }) {
  return (
    <View style={styles.status}>
      <ActivityIndicator color={theme.ice} />
      <Text style={styles.statusBody}>{label}</Text>
    </View>
  );
}

export function UpdatedLine({ fetchedAt, stale }: { fetchedAt?: string; stale?: boolean }) {
  if (!fetchedAt) return null;
  return <Text style={styles.updated}>{formatUpdated(fetchedAt, Boolean(stale))}</Text>;
}

export function WarningLine({ warnings }: { warnings?: string[] }) {
  if (!warnings?.length) return null;
  return <Text style={styles.warning}>Osa sarjoista ei päivittynyt.</Text>;
}

const styles = StyleSheet.create({
  dateBlock: { gap: 8 },
  dateNav: { flexDirection: 'row', gap: 8 },
  navBtn: { minHeight: 36, borderRadius: 999, backgroundColor: theme.pill, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  navText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  strip: { gap: 8, paddingVertical: 2 },
  day: { minHeight: 40, borderRadius: 999, backgroundColor: theme.pill, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: theme.text },
  dayText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  dayTextOn: { color: theme.bg },
  switch: { flexDirection: 'row', gap: 8 },
  pill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: theme.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pillOn: { backgroundColor: theme.text },
  pillText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  pillTextOn: { color: theme.bg },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: '#3A1714', borderColor: theme.live },
  chipText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  chipTextOn: { color: theme.live },
  section: { marginTop: 8, marginBottom: 2 },
  status: { paddingVertical: 36, alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  statusTitle: { color: theme.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  statusBody: { color: theme.muted, fontSize: 15, textAlign: 'center', lineHeight: 22 },
  retry: { marginTop: 6, backgroundColor: theme.pill, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  retryText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  updated: { color: theme.faint, fontSize: 14, paddingVertical: 8 },
  warning: { color: theme.gold, fontSize: 14, paddingBottom: 8 },
});
