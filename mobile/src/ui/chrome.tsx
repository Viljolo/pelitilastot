import { formatUpdated, type LeagueFilter, type SeasonOption } from '@tulospalvelu/shared';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { hit, theme, type } from '../theme';
import { SelectButton } from './SelectSheet';

export { DateBar as DateSwitch } from './DateBar';

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string; testID?: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            testID={option.testID ?? `segment-${option.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.id)}
            style={[styles.segmentItem, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function LeagueFilter({ value, onChange }: { value: LeagueFilter; onChange: (value: LeagueFilter) => void }) {
  return (
    <Segmented
      value={value}
      onChange={onChange}
      options={[
        { id: 'all', label: 'Kaikki', testID: 'league-filter-all' },
        { id: 'liiga', label: 'Liiga', testID: 'league-filter-liiga' },
        { id: 'nhl', label: 'NHL', testID: 'league-filter-nhl' },
      ]}
    />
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
    <SelectButton
      label="Kausi"
      value={value || null}
      options={seasons.map((season) => ({ id: season.id, label: season.label, hint: season.current ? 'nyt' : undefined }))}
      onChange={(id) => id && onChange(id)}
      testID="season-select"
    />
  );
}

export function ScreenHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.header}>
      <Text style={type.title}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.headerAction}>
          <Text style={styles.headerActionText}>{action}</Text>
        </Pressable>
      ) : (
        <View />
      )}
    </View>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.back} hitSlop={8}>
      <Text style={styles.backText}>Takaisin</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: hit, gap: 12 },
  headerAction: { minHeight: hit, justifyContent: 'center', paddingHorizontal: 4 },
  headerActionText: { color: theme.ice, fontSize: 15, fontWeight: '700' },
  back: { alignSelf: 'flex-start', minHeight: hit, justifyContent: 'center' },
  backText: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  segment: {
    flexDirection: 'row',
    backgroundColor: theme.pill,
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    minHeight: hit - 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentOn: { backgroundColor: theme.text },
  segmentText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  segmentTextOn: { color: theme.bg },
  section: { marginTop: 4, marginBottom: 2 },
  status: { paddingVertical: 40, alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  statusTitle: { color: theme.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  statusBody: { color: theme.muted, fontSize: 15, textAlign: 'center', lineHeight: 22 },
  retry: { marginTop: 6, minHeight: hit, backgroundColor: theme.pill, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  updated: { color: theme.faint, fontSize: 13, paddingVertical: 2 },
  warning: { color: theme.gold, fontSize: 14, paddingBottom: 4 },
});
