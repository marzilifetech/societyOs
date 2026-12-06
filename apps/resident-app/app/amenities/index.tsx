import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  useDesignSystem,
} from '@marzi/ui-native';

import {
  AMENITIES_KEY,
  amenitySummary,
  type Amenity,
} from '../../src/components/amenities/amenity';
import { api } from '../../src/lib/api';

type IoniconName = keyof typeof Ionicons.glyphMap;

/** A recognisable glyph from the amenity's name; a building otherwise. */
const ICONS: [string, IoniconName][] = [
  ['pool', 'water-outline'],
  ['swim', 'water-outline'],
  ['gym', 'barbell-outline'],
  ['badminton', 'tennisball-outline'],
  ['tennis', 'tennisball-outline'],
  ['court', 'tennisball-outline'],
  ['garden', 'leaf-outline'],
  ['library', 'library-outline'],
  ['yoga', 'body-outline'],
  ['hall', 'people-outline'],
  ['club', 'people-outline'],
];
const iconFor = (name: string): IoniconName =>
  ICONS.find(([k]) => name.toLowerCase().includes(k))?.[1] ?? 'business-outline';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The society's amenities. Each is one row that opens it, read with its
 * hours, size and price; the row used to sit beside a separate "Book"
 * button, so the card itself led nowhere.
 */
export default function AmenitiesScreen() {
  const ds = useDesignSystem();
  const query = useQuery({
    queryKey: AMENITIES_KEY,
    queryFn: () => api.get<Amenity[]>('/amenities'),
  });

  let body;
  if (query.isPending) {
    body = [1, 2, 3].map((i) => <Skeleton key={i} height={84} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="The amenities could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="business-outline"
        title="No amenities yet"
        body="Your society has not listed anything to book. Ask the office if you expected to see one."
      />
    );
  } else {
    body = (
      <Card padding="none">
        {query.data.map((amenity) => (
          <ListRow
            key={amenity.id}
            title={amenity.name}
            subtitle={amenitySummary(amenity)}
            leading={
              <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
                <Ionicons name={iconFor(amenity.name)} size={22} color={ds.colors['primary-ink']} />
              </View>
            }
            trailing="chevron"
            onPress={() => router.push(`/amenities/${amenity.id}`)}
          />
        ))}
      </Card>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Amenities"
          subtitle="Book the clubhouse, a court or anything else your society offers."
          onBack={back}
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Card padding="none">
        <ListRow
          title="Your bookings"
          subtitle="See or cancel what you have booked."
          trailing="chevron"
          onPress={() => router.push('/amenities/bookings')}
        />
      </Card>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
