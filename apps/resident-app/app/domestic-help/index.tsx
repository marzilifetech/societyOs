import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ChipGroup,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { api } from '../../src/lib/api';
import { localDateString } from '../../src/utils/date';
import { domesticHelpRoleLabel } from '../../src/utils/labels';

type DomesticHelp = {
  id: string;
  name: string;
  role: string;
  /** true came, false absent, null not marked today. */
  presentToday?: boolean | null;
};

type Mark = 'present' | 'absent';

const LIST_KEY = ['domestic-help'] as const;
const MARKS: { value: Mark; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
];

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function markOf(presentToday: boolean | null | undefined): Mark[] {
  if (presentToday === true) return ['present'];
  if (presentToday === false) return ['absent'];
  return [];
}

export default function DomesticHelpScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();

  const query = useQuery<DomesticHelp[]>({
    queryKey: LIST_KEY,
    queryFn: () => api.get<DomesticHelp[]>('/domestic-help'),
  });

  /** The mark shows at once; a failed save puts it back and says so. */
  const mark = useMutation<
    unknown,
    Error,
    { helper: DomesticHelp; present: boolean },
    { prev?: DomesticHelp[] }
  >({
    mutationFn: ({ helper, present }) =>
      api.post(`/domestic-help/${helper.id}/attendance`, {
        date: localDateString(),
        status: present ? 'PRESENT' : 'ABSENT',
      }),
    onMutate: async ({ helper, present }) => {
      await qc.cancelQueries({ queryKey: LIST_KEY });
      const prev = qc.getQueryData<DomesticHelp[]>(LIST_KEY);
      qc.setQueryData<DomesticHelp[]>(LIST_KEY, (old) =>
        old?.map((h) => (h.id === helper.id ? { ...h, presentToday: present } : h)),
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(LIST_KEY, ctx.prev);
      toast.show({ tone: 'danger', message: `Not saved. ${err.message || 'Please try again.'}` });
    },
    onSuccess: (_res, { helper, present }) =>
      toast.show({
        tone: 'success',
        message: `${helper.name} marked ${present ? 'present' : 'absent'} for today.`,
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: LIST_KEY }),
  });

  const choose = (helper: DomesticHelp, next: Mark[]) => {
    const value = next[0];
    if (!value || markOf(helper.presentToday)[0] === value) return;
    void swallow(() => Haptics.selectionAsync());
    mark.mutate({ helper, present: value === 'present' });
  };

  const add = () => router.push('/domestic-help/add');

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={150} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your domestic help could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="people-outline"
        title="No domestic help yet"
        body="Add your cook, maid or driver to mark their attendance and note what you pay them."
        action={{ label: 'Add a helper', onPress: add }}
      />
    );
  } else {
    body = query.data.map((helper) => (
      <Card key={helper.id} padding="none">
        <ListRow
          title={helper.name}
          subtitle={domesticHelpRoleLabel(helper.role)}
          leading={
            <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
              <Ionicons name="person" size={22} color={ds.colors['primary-ink']} />
            </View>
          }
          trailing="chevron"
          onPress={() => router.push(`/domestic-help/${helper.id}`)}
        />
        <View style={[styles.today, { paddingHorizontal: ds.sizes.cardPadding }]}>
          <Text variant="caption" tone="muted">
            Today
          </Text>
          <ChipGroup
            accessibilityLabel={`Today, ${helper.name}`}
            options={MARKS}
            value={markOf(helper.presentToday)}
            onChange={(next) => choose(helper, next)}
          />
        </View>
      </Card>
    ));
  }

  const hasHelpers = !!query.data && query.data.length > 0;

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Domestic help"
          subtitle="Mark today’s attendance, or open someone for their month and payments."
          onBack={back}
        />
      }
      footer={
        hasHelpers ? (
          <Button icon="add" tone="secondary" fullWidth onPress={add}>
            Add a helper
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
  today: { gap: 6, paddingBottom: 16 },
});
