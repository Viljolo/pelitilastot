import { countryFlag, countryName } from '@tulospalvelu/shared';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

export function Flag({ code }: { code: string | null | undefined }) {
  const flag = countryFlag(code);
  if (!flag) return null;
  return (
    <Text style={styles.flag} accessibilityLabel={countryName(code)}>
      {flag}
    </Text>
  );
}

export function PlayerName({ name, nationality, sub }: { name: string; nationality?: string | null; sub?: string }) {
  return (
    <View>
      <View style={styles.line}>
        <Flag code={nationality} />
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
      </View>
      {sub ? (
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flag: { fontSize: 14 },
  name: { flexShrink: 1, color: theme.text, fontSize: 15, fontWeight: '700' },
  sub: { color: theme.faint, fontSize: 12, fontWeight: '600', marginTop: 1 },
});
