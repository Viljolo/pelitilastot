import { statCells, type StatLine } from '@tulospalvelu/shared';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

export function StatGrid({ line }: { line: StatLine }) {
  const cells = statCells(line).filter((cell) => cell.value !== '');
  return (
    <View style={styles.row}>
      {cells.map((cell) => (
        <View key={cell.label} style={styles.cell}>
          <Text style={styles.value}>{cell.value}</Text>
          <Text style={styles.label}>{cell.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    minWidth: 64,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  value: { color: theme.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  label: { color: theme.faint, fontSize: 12, fontWeight: '700', marginTop: 2 },
});
