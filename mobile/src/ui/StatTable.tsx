import { fitColumns, type SortDir, type StatColumn } from '@tulospalvelu/shared';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

const PLACE_W = 28;
const GAP = 4;

/**
 * Responsive, sortable table without horizontal scrolling: it shows as many
 * columns as fit (most important first), so rotating the phone reveals more.
 */
export function StatTable<Row>({
  rows,
  columns,
  width,
  nameMin = 132,
  nameLabel = 'Pelaaja',
  sortKey,
  sortDir,
  onSort,
  renderName,
  rowKey,
  onPressRow,
  place,
  pageSize = 50,
  highlight,
  testID,
}: {
  rows: Row[];
  columns: StatColumn<Row>[];
  width: number;
  nameMin?: number;
  nameLabel?: string;
  sortKey?: string | null;
  sortDir?: SortDir;
  onSort?: (key: string) => void;
  renderName: (row: Row) => ReactNode;
  rowKey: (row: Row) => string;
  onPressRow?: (row: Row) => void;
  place?: (row: Row, index: number) => string | number;
  pageSize?: number;
  highlight?: (row: Row) => boolean;
  testID?: string;
}) {
  const [limit, setLimit] = useState(pageSize);
  const placeW = place ? PLACE_W + GAP : 0;
  // Row padding (12) + border (2) + gap after the name (GAP).
  const visible = fitColumns(columns, rows, width - placeW - nameMin - 14 - GAP, GAP);
  const shown = rows.slice(0, limit);
  const hidden = columns.length - visible.length;
  return (
    <View style={styles.table} testID={testID}>
      <View style={[styles.row, styles.headerRow]}>
        {place ? <Text style={[styles.place, styles.headText]}>#</Text> : null}
        <Text style={[styles.name, styles.headText, styles.nameHead]} numberOfLines={1}>
          {nameLabel}
        </Text>
        {visible.map((column) => {
          const on = column.key === sortKey;
          return (
            <Pressable
              key={column.key}
              accessibilityRole="button"
              accessibilityLabel={`Järjestä: ${column.title}`}
              disabled={!onSort}
              onPress={() => onSort?.(column.key)}
              hitSlop={{ top: 8, bottom: 8 }}
              style={{ width: column.width }}
            >
              <Text style={[styles.headText, styles.cellText, on && styles.headOn]} numberOfLines={1}>
                {column.label}
                {on ? (sortDir === 'asc' ? '▲' : '▼') : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {shown.map((row, index) => {
        const body = (
          <>
            {place ? <Text style={[styles.place, styles.placeText]}>{place(row, index)}</Text> : null}
            <View style={styles.name}>{renderName(row)}</View>
            {visible.map((column) => (
              <Text
                key={column.key}
                style={[styles.cellText, { width: column.width }, column.key === sortKey && styles.sorted]}
                numberOfLines={1}
              >
                {column.format(row)}
              </Text>
            ))}
          </>
        );
        const style = [styles.row, index % 2 === 1 && styles.alt, highlight?.(row) && styles.highlight];
        return onPressRow ? (
          <Pressable key={rowKey(row)} accessibilityRole="button" onPress={() => onPressRow(row)} style={style}>
            {body}
          </Pressable>
        ) : (
          <View key={rowKey(row)} style={style}>
            {body}
          </View>
        );
      })}
      {rows.length > limit ? (
        <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + pageSize)} style={styles.more}>
          <Text style={styles.moreText}>Näytä lisää ({rows.length - limit})</Text>
        </Pressable>
      ) : null}
      {hidden > 0 ? <Text style={styles.hint}>Käännä puhelin vaakaan, niin näet {hidden} saraketta lisää.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { borderRadius: 14, borderWidth: 1, borderColor: theme.line, overflow: 'hidden', backgroundColor: theme.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, minHeight: 44, paddingHorizontal: 6, paddingVertical: 6 },
  headerRow: { minHeight: 36, backgroundColor: theme.header, borderBottomWidth: 1, borderBottomColor: theme.line },
  alt: { backgroundColor: theme.rowAlt },
  highlight: { backgroundColor: '#1A2332' },
  place: { width: PLACE_W, textAlign: 'center' },
  placeText: { color: theme.faint, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  name: { flex: 1, minWidth: 0 },
  nameHead: { textAlign: 'left' },
  headText: { color: theme.faint, fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  headOn: { color: theme.ice },
  cellText: { color: theme.muted, fontSize: 14, fontWeight: '600', textAlign: 'right', fontVariant: ['tabular-nums'] },
  sorted: { color: theme.text, fontWeight: '800' },
  more: { alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: theme.line },
  moreText: { color: theme.ice, fontSize: 14, fontWeight: '700' },
  hint: { color: theme.faint, fontSize: 12, textAlign: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.line },
});
