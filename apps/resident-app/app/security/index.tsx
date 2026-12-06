import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Card,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { CallRow, telUrl } from '../../src/components/emergency/CallRow';
import { emergencyFamily, FAMILY_KEY, type FamilyMember } from '../../src/components/family/member';
import { api } from '../../src/lib/api';
import {
  NATIONAL_EMERGENCY_NUMBERS,
  readEmergencyContacts,
  SOCIETY_CONTACTS_KEY,
} from '../../src/utils/emergency-contacts';

type IconName = keyof typeof Ionicons.glyphMap;

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const NATIONAL_ICONS: IconName[] = ['alert-circle', 'car-sport', 'flame', 'medkit'];

/**
 * Who to call in an emergency, one tap each: family marked as emergency
 * contacts, then the society's numbers, then the national ones. Family is
 * first because the "Emergency contact" switch on a family member promised
 * exactly that — and nothing read it before.
 */
export default function EmergencyContactsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const family = useQuery({
    queryKey: FAMILY_KEY,
    queryFn: () => api.get<FamilyMember[]>('/family-members'),
  });
  const society = useQuery({
    queryKey: SOCIETY_CONTACTS_KEY,
    queryFn: () => api.get<unknown>('/residents/society/emergency-contacts'),
    staleTime: 30 * 60_000,
  });

  const call = (phone: string) => {
    Linking.openURL(telUrl(phone)).catch(() =>
      toast.show({ tone: 'danger', message: `Could not start the call. Please dial ${phone}.` }),
    );
  };

  const callable = emergencyFamily(family.data);
  let familyBody;
  if (family.isPending) {
    familyBody = <Skeleton height={72} radius={radiusRoles.card} />;
  } else if (family.isError && !family.data) {
    // A family list that did not load must not stand between a resident and
    // the numbers below it.
    familyBody = (
      <Banner
        tone="warning"
        title="Your family’s numbers did not load"
        action={{ label: 'Load them again', onPress: () => void family.refetch() }}
      />
    );
  } else if (callable.length === 0) {
    familyBody = (
      <Card padding="none">
        <ListRow
          title="Add family to call in one tap"
          subtitle="Turn on “Emergency contact” for a family member with a phone number."
          leading={
            <Ionicons
              name="person-add-outline"
              size={ds.sizes.iconMd}
              color={ds.colors['primary-ink']}
            />
          }
          trailing="chevron"
          onPress={() => router.push('/family')}
        />
      </Card>
    );
  } else {
    familyBody = (
      <Card padding="none">
        {callable.map((m) => {
          const phone = (m.phone ?? '').trim();
          return (
            <CallRow
              key={m.id}
              name={`${m.name} (${m.relationship})`}
              phone={phone}
              icon="person"
              onCall={() => call(phone)}
            />
          );
        })}
      </Card>
    );
  }

  const societyNumbers = readEmergencyContacts(society.data);
  let societyBody;
  if (society.isPending) {
    societyBody = <Skeleton height={72} radius={radiusRoles.card} />;
  } else if (society.isError && !society.data) {
    societyBody = (
      <ErrorState
        body="Your society’s numbers could not be loaded. The national numbers below still work."
        onRetry={() => void society.refetch()}
      />
    );
  } else if (societyNumbers.length === 0) {
    societyBody = (
      <Text variant="body" tone="muted">
        Your society has not added its security numbers yet. Ask the office to add them.
      </Text>
    );
  } else {
    societyBody = (
      <Card padding="none">
        {societyNumbers.map((c) => (
          <CallRow
            key={`${c.label}-${c.phone}`}
            name={c.label}
            phone={c.phone}
            icon={/security|guard|gate/i.test(c.label) ? 'shield-checkmark' : 'call'}
            onCall={() => call(c.phone)}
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
          title="Emergency contacts"
          subtitle="One tap to call."
          onBack={back}
        />
      }
      onRefresh={() => {
        void family.refetch();
        void society.refetch();
      }}
      refreshing={family.isRefetching || society.isRefetching}
    >
      <Banner
        tone="danger"
        title="In an emergency"
        body="Call your society’s security first. For police, fire or an ambulance, call 112."
      />
      <Stack gap="sm">
        <Text variant="headline">Your family</Text>
        {familyBody}
      </Stack>
      <Stack gap="sm">
        <Text variant="headline">Your society</Text>
        {societyBody}
      </Stack>
      <Stack gap="sm">
        <Text variant="headline">National numbers</Text>
        <Card padding="none">
          {NATIONAL_EMERGENCY_NUMBERS.map((c, i) => (
            <CallRow
              key={c.phone}
              name={c.label}
              phone={c.phone}
              icon={NATIONAL_ICONS[i] ?? 'call'}
              onCall={() => call(c.phone)}
            />
          ))}
        </Card>
      </Stack>
    </Screen>
  );
}
