import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';

export interface SelectOption {
  id: string;
  label: string;
  hint?: string;
  prefix?: string;
}

/** Compact dropdown-style button that opens a bottom sheet. Replaces horizontally scrolling chip strips. */
export function SelectButton({
  label,
  value,
  options,
  onChange,
  allLabel,
  testID,
  grow = true,
}: {
  label: string;
  value: string | null;
  options: SelectOption[];
  onChange: (id: string | null) => void;
  allLabel?: string;
  testID?: string;
  grow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const selected = options.find((option) => option.id === value);
  const items: SelectOption[] = allLabel ? [{ id: '__all__', label: allLabel }, ...options] : options;
  const shown = selected ? `${selected.prefix ? `${selected.prefix} ` : ''}${selected.label}` : allLabel ?? 'Valitse';
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        onPress={() => setOpen(true)}
        style={[styles.button, grow && styles.grow, selected && allLabel ? styles.buttonOn : null]}
      >
        <Text style={styles.buttonLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.buttonValue} numberOfLines={1}>
          {shown} ▾
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} supportedOrientations={['portrait', 'landscape']}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Sulje" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={10}>
              <Text style={styles.close}>Valmis</Text>
            </Pressable>
          </View>
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => {
              const on = item.id === '__all__' ? value == null : item.id === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(item.id === '__all__' ? null : item.id);
                    setOpen(false);
                  }}
                  style={[styles.item, on && styles.itemOn]}
                >
                  {item.prefix ? <Text style={styles.prefix}>{item.prefix}</Text> : null}
                  <Text style={[styles.itemText, on && styles.itemTextOn]} numberOfLines={1}>
                    {item.label}
                  </Text>
                  {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
                  {on ? <Text style={styles.check}>✓</Text> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: theme.pill,
    borderWidth: 1,
    borderColor: theme.line,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: 0 },
  buttonOn: { borderColor: theme.ice },
  buttonLabel: { color: theme.faint, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  buttonValue: { color: theme.text, fontSize: 14, fontWeight: '700', marginTop: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    maxHeight: '70%',
    backgroundColor: theme.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: theme.line,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.line },
  sheetTitle: { color: theme.text, fontSize: 17, fontWeight: '800' },
  close: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line },
  itemOn: { backgroundColor: theme.pill },
  prefix: { fontSize: 18 },
  itemText: { flex: 1, color: theme.muted, fontSize: 16, fontWeight: '600' },
  itemTextOn: { color: theme.text },
  hint: { color: theme.faint, fontSize: 13, fontVariant: ['tabular-nums'] },
  check: { color: theme.ice, fontSize: 16, fontWeight: '800' },
});
