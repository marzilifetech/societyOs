import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  BottomSheet,
  Divider,
  Skeleton,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { api } from '../../lib/api';

export type FlatRow = {
  flatId: string;
  block: string;
  number: string;
  primaryResidentId: string | null;
  primaryResidentName: string | null;
};

/** Every flat in the guard's society, with its primary resident. */
export function useStaffFlats() {
  return useQuery({
    queryKey: ['staff-flats'],
    queryFn: async () => {
      const raw = await api.get<object>('/staff/flats');
      return unwrapApiEnvelope<FlatRow[]>(raw);
    },
    staleTime: 5 * 60_000,
  });
}

/** Search by flat number or resident name; pick one. */
export function FlatPickerSheet({
  visible,
  onClose,
  onPick,
  selectedFlatId,
  testID = 'flat-sheet',
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (flat: FlatRow) => void;
  selectedFlatId?: string | null;
  testID?: string;
}) {
  const { data: flats = [], isLoading } = useStaffFlats();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return flats;
    return flats.filter((f) =>
      `${f.block}-${f.number} ${f.primaryResidentName ?? ''}`.toLowerCase().includes(q),
    );
  }, [flats, search]);

  const close = () => {
    onClose();
    setSearch('');
  };

  return (
    <BottomSheet visible={visible} title="Choose flat" onClose={close} testID={testID}>
      <TextField
        label="Search"
        value={search}
        onChangeText={setSearch}
        placeholder="e.g. A-302 or Sharma"
      />
      {isLoading ? (
        <View style={styles.gap}>
          <Skeleton height={48} />
          <Skeleton height={48} />
          <Skeleton height={48} />
        </View>
      ) : (
        <FlatList
          style={styles.sheetList}
          data={filtered}
          keyExtractor={(f) => f.flatId}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <Text variant="body" tone="muted" style={[styles.centredText, styles.empty]}>
              {search ? `No flats match “${search}”` : 'No flats yet'}
            </Text>
          }
          renderItem={({ item }) => (
            <PickRow
              title={`Flat ${item.block}-${item.number}`}
              subtitle={item.primaryResidentName ?? 'No resident assigned'}
              selected={item.flatId === selectedFlatId}
              onPress={() => {
                onPick(item);
                close();
              }}
            />
          )}
        />
      )}
    </BottomSheet>
  );
}

/** The field that opens the sheet: the chosen flat, or how to find one. */
export function FlatField({ flat, onPress }: { flat: FlatRow | null; onPress: () => void }) {
  const ds = useDesignSystem();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Pick a flat"
      accessibilityValue={flat ? { text: `Flat ${flat.block}-${flat.number}` } : undefined}
      style={[
        styles.picker,
        {
          backgroundColor: ds.colors.card,
          borderColor: ds.colors.input,
          minHeight: ds.sizes.controlHeight + 8,
        },
      ]}
    >
      <Ionicons name="home" size={20} color={ds.colors['primary-ink']} />
      <View style={styles.flex1}>
        {flat ? (
          <>
            <Text variant="bodyStrong">
              Flat {flat.block}-{flat.number}
            </Text>
            <Text variant="caption" tone="muted">
              {flat.primaryResidentName ?? 'No resident assigned'}
            </Text>
          </>
        ) : (
          <Text variant="body" tone="muted">
            Search by flat number or resident name
          </Text>
        )}
      </View>
      <Ionicons name="chevron-down" size={18} color={ds.colors['muted-foreground']} />
    </Tappable>
  );
}

/** One choice in a picker sheet: a radio, named with its detail. */
export function PickRow({
  title,
  subtitle,
  selected,
  onPress,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={[styles.pickRow, { minHeight: ds.sizes.listRowMinHeight }]}
    >
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
      />
      <View style={styles.flex1}>
        <Text variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radiusRoles.control,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sheetList: { flexShrink: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  centredText: { textAlign: 'center' },
  empty: { paddingVertical: 32 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
