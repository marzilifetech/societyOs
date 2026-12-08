import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Card,
  EmptyState,
  ErrorState,
  Hero,
  ListRow,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useKeyboardHeight,
} from '@marzi/ui-native';

import { filterSocieties } from '@societyos/mobile-core';

import { AuthSheet } from '../../src/components/auth/AuthFrame';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

interface Society {
  id: string;
  name: string;
  city: string | null;
}

/** Cards shaped like the society rows, so the list fills in place. */
function LoadingRows() {
  const ds = useDesignSystem();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading societies"
      style={styles.list}
    >
      {[0, 1, 2].map((row) => (
        <Card key={row} padding="md">
          <View style={[styles.loadingRow, { minHeight: ds.sizes.listRowMinHeight - 32 }]}>
            <Skeleton width="70%" height={16} />
            <Skeleton width="40%" height={12} />
          </View>
        </Card>
      ))}
    </View>
  );
}

export default function SocietySelectScreen() {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [search, setSearch] = useState('');

  const {
    data: societies,
    isLoading,
    isError,
    refetch,
  } = useQuery<Society[]>({
    queryKey: ['societies'],
    queryFn: () => getUnwrappedArray<Society>('/societies'),
    // Always ask. When the phone's reachability check says "no internet",
    // react-query pauses the request instead of failing it, and with nothing
    // cached this first screen fell through to "No societies yet — ask your
    // society admin". A real attempt either loads or lands on Try again.
    networkMode: 'always',
  });

  // `city` can be missing; reading it as text crashed this first screen once.
  const filtered = filterSocieties(societies, search);

  const handleSelect = (society: Society) => {
    router.push({
      pathname: '/(auth)/phone-entry',
      params: { societyId: society.id, societyName: society.name },
    });
  };

  let body;
  if (isLoading) {
    body = <LoadingRows />;
  } else if (isError) {
    // Offline or a server error used to read "No societies found", with no
    // way forward, on the very first screen of the app.
    body = (
      <ErrorState
        title="We couldn’t load the societies"
        body="Check your internet connection, then try again."
        onRetry={() => void refetch()}
      />
    );
  } else if (filtered.length === 0) {
    body = societies?.length ? (
      <EmptyState
        icon="search"
        title="No matches"
        body="Check the spelling, or search by city instead."
      />
    ) : (
      <EmptyState
        icon="business"
        title="No societies yet"
        body="Ask your society admin to register your society."
      />
    );
  }

  const listBottom =
    (keyboard > 0 ? 0 : insets.bottom) +
    ds.sizes.sectionGap +
    (Platform.OS === 'android' ? keyboard : 0);

  return (
    <View style={[styles.fill, { backgroundColor: ds.colors.background }]}>
      <StatusBar style="light" />
      <Hero
        icon="business"
        step={{ current: 1, total: 3 }}
        title="Find your society"
        subtitle="Staff sign-in. Search by name or city."
        compact={keyboard > 0}
      />
      <AuthSheet>
        <TextField
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Society name or city"
        />
      </AuthSheet>

      {body ? (
        <View style={{ padding: ds.sizes.screenPadding }}>{body}</View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.list,
            { padding: ds.sizes.screenPadding, paddingBottom: listBottom },
          ]}
          ListHeaderComponent={
            <Text variant="label" tone="muted">
              {filtered.length === 1 ? '1 society' : `${filtered.length} societies`}
            </Text>
          }
          renderItem={({ item }) => (
            <Card padding="none">
              <ListRow
                title={item.name}
                subtitle={item.city ?? undefined}
                trailing="chevron"
                onPress={() => handleSelect(item)}
              />
            </Card>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { gap: 12 },
  loadingRow: { gap: 8 },
});
