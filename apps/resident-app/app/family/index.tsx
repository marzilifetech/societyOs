import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  useDesignSystem,
} from '@marzi/ui-native';

import { FAMILY_KEY, memberSummary, type FamilyMember } from '../../src/components/family/member';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const add = () => router.push('/family/add');

/**
 * The family registered under the resident. Each member opens to change or
 * remove them — there was no way to do either. An emergency contact is said
 * in words, not a red "SOS" tag, and so is a blood group.
 */
export default function FamilyScreen() {
  const ds = useDesignSystem();
  const query = useQuery({
    queryKey: FAMILY_KEY,
    queryFn: () => api.get<FamilyMember[]>('/family-members'),
  });

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={72} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your family members could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="people-outline"
        title="No family members yet"
        body="Add the people who live with you, or whom to call in an emergency."
        action={{ label: 'Add a family member', onPress: add }}
      />
    );
  } else {
    body = (
      <Card padding="none">
        {query.data.map((m) => (
          <ListRow
            key={m.id}
            title={m.name}
            subtitle={[memberSummary(m), m.isEmergencyContact ? 'Emergency contact' : null]
              .filter(Boolean)
              .join(' · ')}
            leading={
              <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
                <Ionicons
                  name={m.isEmergencyContact ? 'call' : 'person'}
                  size={20}
                  color={ds.colors['primary-ink']}
                />
              </View>
            }
            trailing="chevron"
            onPress={() => router.push(`/family/${m.id}`)}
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
          title="Family"
          subtitle="The people registered under your home."
          onBack={back}
        />
      }
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="person-add-outline" tone="secondary" fullWidth onPress={add}>
            Add a family member
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
