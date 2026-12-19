import { addCalendarDays, dateStripDays, dayChipLabel, formatFinnishDate } from '@tulospalvelu/shared';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hit, theme } from '../theme';

function chipTestId(date: string, today: string): string | undefined {
  if (date === addCalendarDays(today, -1)) return 'date-eilen';
  if (date === today) return 'date-tanaan';
  if (date === addCalendarDays(today, 1)) return 'date-huomenna';
  return undefined;
}

function weekdayShort(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat('fi-FI', { weekday: 'short', timeZone: 'UTC' }).format(date).replace('.', '');
}

function monthTitle(year: number, month: number): string {
  const date = new Date(Date.UTC(year, month - 1, 1, 12));
  const formatted = new Intl.DateTimeFormat('fi-FI', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function ymd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function monthCells(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const mondayFirst = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: mondayFirst }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(ymd(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const WEEKDAYS = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'];

export function DateBar({
  value,
  today,
  onChange,
}: {
  value: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const days = dateStripDays(value, 7);
  const [open, setOpen] = useState(false);

  return (
    <View>
      <View style={styles.strip} testID="date-bar" accessibilityLabel={formatFinnishDate(value)}>
        {days.map((date) => {
          const selected = date === value;
          const [, month, day] = date.split('-').map(Number);
          const isToday = date === today;
          const top = isToday ? 'Tänään' : weekdayShort(date);
          return (
            <Pressable
              key={date}
              testID={chipTestId(date, today)}
              accessibilityRole="button"
              accessibilityLabel={selected ? `${dayChipLabel(date, today)}. Avaa kalenteri` : dayChipLabel(date, today)}
              accessibilityHint={selected ? 'Avaa kalenteri' : undefined}
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) setOpen(true);
                else onChange(date);
              }}
              style={[styles.day, selected && styles.dayOn]}
            >
              <Text style={[styles.top, selected && styles.onText, isToday && !selected && styles.today]} numberOfLines={1}>
                {top}
              </Text>
              <Text style={[styles.num, selected && styles.onText]}>
                {day}.{month}.
              </Text>
            </Pressable>
          );
        })}
      </View>
      <CalendarSheet
        visible={open}
        value={value}
        today={today}
        onClose={() => setOpen(false)}
        onChange={(date) => {
          onChange(date);
          setOpen(false);
        }}
      />
    </View>
  );
}

function CalendarSheet({
  visible,
  value,
  today,
  onClose,
  onChange,
}: {
  visible: boolean;
  value: string;
  today: string;
  onClose: () => void;
  onChange: (date: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [year, month] = value.split('-').map(Number);
  const [cursor, setCursor] = useState({ year, month });
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor.month, cursor.year]);

  function shift(delta: number) {
    const next = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => setCursor({ year, month })}
      supportedOrientations={['portrait', 'landscape']}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Sulje kalenteri" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.sheetHead}>
          <Pressable accessibilityRole="button" accessibilityLabel="Edellinen kuukausi" onPress={() => shift(-1)} style={styles.monthBtn}>
            <Text style={styles.monthBtnText}>Edellinen</Text>
          </Pressable>
          <Text style={styles.sheetTitle}>{monthTitle(cursor.year, cursor.month)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Seuraava kuukausi" onPress={() => shift(1)} style={styles.monthBtn}>
            <Text style={styles.monthBtnText}>Seuraava</Text>
          </Pressable>
        </View>
        <View style={styles.weekHead}>
          {WEEKDAYS.map((label) => (
            <Text key={label} style={styles.weekHeadText}>
              {label}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {cells.map((date, index) => {
            if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
            const selected = date === value;
            const isToday = date === today;
            const day = Number(date.slice(8));
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={dayChipLabel(date, today)}
                accessibilityState={{ selected }}
                onPress={() => onChange(date)}
                style={[styles.cell, selected && styles.cellOn]}
              >
                <Text style={[styles.cellText, selected && styles.onText, isToday && !selected && styles.today]}>{day}</Text>
              </Pressable>
            );
          })}
        </View>
        {value !== today ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(today)}
            style={styles.todayJump}
          >
            <Text style={styles.todayJumpText}>Siirry tähän päivään</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.todayJump}>
          <Text style={styles.todayJumpText}>Valmis</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 4 },
  day: {
    flex: 1,
    minHeight: hit + 8,
    minWidth: 0,
    borderRadius: 12,
    backgroundColor: theme.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  dayOn: { backgroundColor: theme.text },
  top: { color: theme.faint, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  num: { color: theme.muted, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  today: { color: theme.ice },
  onText: { color: theme.bg },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    backgroundColor: theme.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: theme.line,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: hit, gap: 8 },
  sheetTitle: { flex: 1, color: theme.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  monthBtn: { minHeight: hit, justifyContent: 'center', paddingHorizontal: 4 },
  monthBtnText: { color: theme.ice, fontSize: 14, fontWeight: '700' },
  weekHead: { flexDirection: 'row', marginTop: 4 },
  weekHeadText: { flex: 1, textAlign: 'center', color: theme.faint, fontSize: 12, fontWeight: '700', paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: hit, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  cellOn: { backgroundColor: theme.text },
  cellText: { color: theme.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  todayJump: { minHeight: hit, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  todayJumpText: { color: theme.ice, fontSize: 15, fontWeight: '700' },
});
