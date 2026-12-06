import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

export type CategoryOption = {
  value: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  subtitle: string;
};

/** Two columns of large tiles. */
export function CategoryGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

/**
 * A hub tile that starts a request: icon, name and a one-line description,
 * all of it read out ("Noise. Loud music, parties or construction.").
 */
export function CategoryTile({
  category,
  onPress,
}: {
  category: CategoryOption;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  return (
    <View style={styles.tile}>
      <Card accessibilityLabel={`${category.label}. ${category.subtitle}.`} onPress={onPress}>
        <View style={styles.tileBody}>
          <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Ionicons name={category.icon} size={28} color={ds.colors['primary-ink']} />
          </View>
          <Text variant="bodyStrong" style={styles.centerText}>
            {category.label}
          </Text>
          <Text variant="caption" tone="muted" style={styles.centerText}>
            {category.subtitle}
          </Text>
        </View>
      </Card>
    </View>
  );
}

/**
 * The same tiles as a radio group, for a form: one is chosen, it says so
 * (checked) and it can always be changed.
 */
export function CategoryPicker({
  options,
  value,
  onChange,
}: {
  options: readonly CategoryOption[];
  value: string | undefined;
  onChange: (option: CategoryOption) => void;
}) {
  const ds = useDesignSystem();
  return (
    <View accessibilityRole="radiogroup" style={styles.grid}>
      {options.map((c) => {
        const selected = value === c.value;
        return (
          <Tappable
            key={c.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${c.label}. ${c.subtitle}.`}
            onPress={() => onChange(c)}
            style={[
              styles.choice,
              {
                padding: ds.sizes.cardPadding,
                backgroundColor: selected ? ds.colors['band-subtle'] : ds.colors.card,
                borderColor: selected ? ds.colors.ring : ds.colors['card-border'],
              },
              selected ? styles.choiceSelected : null,
            ]}
          >
            <Ionicons
              name={c.icon}
              size={28}
              color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
            />
            <Text variant="bodyStrong" style={styles.centerText}>
              {c.label}
            </Text>
            <Text variant="caption" tone="muted" style={styles.centerText}>
              {c.subtitle}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48%' },
  tileBody: { alignItems: 'center', gap: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choice: {
    width: '48%',
    alignItems: 'center',
    gap: 6,
    borderRadius: radiusRoles.card,
    borderWidth: 1,
  },
  choiceSelected: { borderWidth: 2 },
  centerText: { textAlign: 'center' },
});
