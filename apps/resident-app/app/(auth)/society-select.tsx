import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  Tappable,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { AuthHero, HERO_OVERLAP_MULTIPLIER } from '@/components/auth/AuthHero';
import { api } from '@/lib/api';
import { APP_VERSION_LABEL } from '@/lib/app-version';
import { callNumber } from '@/lib/links';

interface Society {
  id: string;
  name: string;
  city: string;
}

const SUPPORT_PHONE = '+918047188888';

/**
 * The first screen a new resident sees: find the society, then the phone
 * step. A list that failed to load says so and tries again — it used to read
 * "No societies available yet", which on a first launch offline told a
 * resident their society was not on Marzi.
 */
export default function SocietySelectScreen() {
  const ds = useDesignSystem();
  const s = ds.sizes;
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');

  const query = useQuery<Society[]>({
    queryKey: ['societies'],
    queryFn: () => api.get<Society[]>('/societies'),
  });

  const term = search.trim().toLowerCase();
  const filtered = (query.data ?? []).filter(
    (soc) => soc.name.toLowerCase().includes(term) || soc.city.toLowerCase().includes(term),
  );

  const choose = (society: Society) => {
    router.push({
      pathname: '/(auth)/phone-entry',
      params: { societyId: society.id, societyName: society.name },
    });
  };

  const pad = { paddingHorizontal: s.screenPadding };
  const chip = { backgroundColor: ds.colors.band, borderRadius: s.radiusMd };

  let content;
  if (query.isPending) {
    // Rows shaped like the society cards, so the list fills in place.
    content = (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading societies"
        testID="societies-loading"
        style={[styles.rows, pad]}
      >
        {[0, 1, 2, 3].map((row) => (
          <Card key={row}>
            <View style={styles.row}>
              <Skeleton testID="skeleton" width={48} height={48} radius={s.radiusMd} />
              <View style={styles.rowText}>
                <Skeleton testID="skeleton" width="70%" height={14} />
                <Skeleton testID="skeleton" width="40%" height={11} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    );
  } else if (query.isError && !query.data) {
    content = (
      <View style={pad}>
        <ErrorState
          body="The society list could not be loaded. Please check your connection."
          onRetry={() => void query.refetch()}
        />
      </View>
    );
  } else {
    const searching = term.length > 0;
    content = (
      <>
        {filtered.length > 0 ? (
          <Text variant="label" tone="muted" style={[styles.count, pad]}>
            {filtered.length === 1 ? '1 society' : `${filtered.length} societies`}
          </Text>
        ) : null}
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // A society list can be long: keep only rows near the viewport.
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          contentContainerStyle={[pad, { paddingBottom: s.sectionGap }]}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <Card onPress={() => choose(item)} accessibilityLabel={`${item.name}, ${item.city}`}>
              <View style={styles.row}>
                <View style={[styles.avatar, chip]}>
                  <Text variant="title3" tone="primary">
                    {item.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong">{item.name}</Text>
                  <View style={styles.city}>
                    <Ionicons
                      name="location-outline"
                      size={s.iconSm}
                      color={ds.colors['muted-foreground']}
                    />
                    <Text variant="caption" tone="muted">
                      {item.city}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={s.iconMd} color={ds.colors['primary-ink']} />
              </View>
            </Card>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={searching ? 'search' : 'business-outline'}
              title={
                searching ? `No societies match “${search.trim()}”` : 'No societies available yet'
              }
              body={
                searching
                  ? 'Try a different name or city.'
                  : 'Your society will appear here once it is added. Call us below to get it listed.'
              }
            />
          }
        />
      </>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: ds.colors.background }]}>
      {/* Maroon hero behind the status bar → light status-bar icons. */}
      <StatusBar style="light" />
      <AuthHero
        icon="business"
        step={{ current: 1, total: 3 }}
        title="Find your society"
        subtitle="Search by name or city to get started."
      />

      {/* Search, overlapping the hero's rounded base. */}
      <View
        style={[
          pad,
          { marginTop: -s.sectionGap * HERO_OVERLAP_MULTIPLIER, marginBottom: s.sectionGap },
        ]}
      >
        <View
          style={[
            styles.search,
            {
              backgroundColor: ds.colors.card,
              borderColor: ds.colors['card-border'],
              borderRadius: s.radiusLg,
              minHeight: s.touchTargetLg,
              shadowColor: ds.colors.foreground,
            },
          ]}
        >
          <Ionicons name="search" size={s.iconMd} color={ds.colors['primary-ink']} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search societies"
            placeholderTextColor={ds.colors['muted-foreground']}
            accessibilityLabel="Search societies"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.searchInput, { fontSize: s.fontBase, color: ds.colors.foreground }]}
          />
          {search.length > 0 ? (
            <Tappable
              onPress={() => setSearch('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clear}
            >
              <Ionicons name="close-circle" size={s.iconMd} color={ds.colors['muted-foreground']} />
            </Tappable>
          ) : null}
        </View>
      </View>

      <View style={styles.flex}>{content}</View>

      <View style={[pad, styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button
          tone="secondary"
          icon="call-outline"
          fullWidth
          accessibilityLabel="Call support to add your society"
          onPress={() => callNumber(SUPPORT_PHONE, 'Support')}
        >
          Can’t find your society? Call us
        </Button>
        <Text variant="caption" tone="muted" style={styles.center}>
          {APP_VERSION_LABEL}
        </Text>
      </View>
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rows: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowText: { flex: 1, gap: 6 },
  avatar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  city: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  count: { marginBottom: 10 },
  separator: { height: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 5,
  },
  searchInput: { flex: 1, paddingVertical: 0, marginLeft: 10 },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingTop: 10, gap: 12 },
  center: { textAlign: 'center' },
});
