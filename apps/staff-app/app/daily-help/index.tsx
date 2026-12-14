import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { RowIcon } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { errorText } from '../../src/lib/doctor';
import { unwrapList } from '../../src/lib/unwrapped-get';

/** A row of GET /staff/daily-help. */
type Helper = {
  id: string;
  name: string;
  role: string;
  photoUrl?: string | null;
  flat: string;
  inToday: boolean;
};

type LetInResult = { id: string; inToday: boolean; alreadyIn: boolean };

const LIST = '/staff/daily-help';
const SEARCH_DELAY_MS = 300;

const ROLE: Record<string, string> = {
  COOK: 'Cook',
  MAID: 'Maid',
  DRIVER: 'Driver',
  GARDENER: 'Gardener',
  OTHER: 'Helper',
};

/** Older helper rows hold a storage key, not an address: no photo for those. */
const photoOf = (h: Helper) => (h.photoUrl && /^https:\/\//.test(h.photoUrl) ? h.photoUrl : null);

/**
 * Daily help at the gate (BRD 3.1.1 "domestic help … with recurring
 * approvals"): the helpers residents have said may come in without a call.
 * Letting one in marks the resident's attendance for today and tells the
 * flat. Anyone not on the list goes through Add entry, where the flat is asked.
 */
export default function DailyHelpGateScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [letting, setLetting] = useState<Helper | null>(null);

  // Ask the server once the guard stops typing, not on every letter.
  useEffect(() => {
    const next = typed.trim();
    const timer = setTimeout(() => setSearch(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const queryKey = ['staff-daily-help', search] as const;
  const {
    data: helpers = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () =>
      unwrapList<Helper>(search ? `${LIST}?search=${encodeURIComponent(search)}` : LIST),
  });

  const letIn = useMutation({
    mutationFn: (h: Helper) =>
      api.post<LetInResult>(`${LIST}/${encodeURIComponent(h.id)}/arrived`, {}),
    onSuccess: (res, h) => {
      qc.setQueriesData<Helper[]>({ queryKey: ['staff-daily-help'] }, (old) =>
        old?.map((row) => (row.id === h.id ? { ...row, inToday: true } : row)),
      );
      toast.show({
        message: res?.alreadyIn
          ? `${h.name} was already in today.`
          : `${h.name} is in. Flat ${h.flat} has been told.`,
        tone: 'success',
      });
    },
    onError: (err, h) =>
      toast.show({ message: `Could not let ${h.name} in. ${errorText(err)}`, tone: 'danger' }),
  });

  const addEntry = (
    <Button tone="outline" icon="person-add-outline" onPress={() => router.push('/entry/new')}>
      Add entry
    </Button>
  );

  let body;
  if (isLoading) {
    body = (
      <View testID="daily-help-loading" style={styles.gap}>
        <Skeleton height={96} radius={radiusRoles.card} />
        <Skeleton height={96} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load daily help." onRetry={() => void refetch()} />;
  } else if (helpers.length === 0) {
    body = search ? (
      <Card padding="none">
        <EmptyState
          icon="search-outline"
          title={`Nobody matches “${search}”`}
          body="Try a name, or a flat as B-204."
        />
      </Card>
    ) : (
      <Card>
        <View style={styles.gap}>
          <EmptyState
            icon="people-outline"
            title="No approved helpers yet"
            body="When a resident says a helper may come in without a call, they appear here. For anyone else, use Add entry and the flat is asked."
          />
          {addEntry}
        </View>
      </Card>
    );
  } else {
    body = helpers.map((h) => {
      const photo = photoOf(h);
      const busy = letIn.isPending && letIn.variables?.id === h.id;
      return (
        <Card key={h.id} testID={`helper-${h.id}`}>
          <View style={styles.row}>
            {photo ? (
              <Image
                testID={`photo-${h.id}`}
                source={{ uri: photo }}
                accessibilityIgnoresInvertColors
                style={[styles.photo, { borderRadius: radiusRoles.pill }]}
              />
            ) : (
              <RowIcon icon="person-outline" />
            )}
            <View style={[styles.fill, styles.gapTight]}>
              <Text variant="title3">{h.name}</Text>
              <Text variant="body" tone="muted">
                {`${ROLE[h.role] ?? 'Helper'} · Flat ${h.flat}`}
              </Text>
            </View>
            {h.inToday ? <Badge tone="success">In today</Badge> : null}
          </View>
          {h.inToday ? null : (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <Button
                fullWidth
                icon="log-in-outline"
                loading={busy}
                disabled={letIn.isPending}
                accessibilityLabel={`Let ${h.name} in`}
                onPress={() => setLetting(h)}
              >
                Let in
              </Button>
            </View>
          )}
        </Card>
      );
    });
  }

  return (
    <SafeAreaView
      testID="staff-daily-help"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Daily help" subtitle="Helpers residents let in without a call" />
      <ScrollView
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <TextField
          label="Find by name or flat"
          value={typed}
          onChangeText={setTyped}
          placeholder="Sunita, or B-204"
          maxLength={40}
        />
        {body}
        {helpers.length > 0 ? (
          <View style={styles.gapTight}>
            <Text variant="caption" tone="muted">
              Not on the list? Add an entry, and the flat is asked.
            </Text>
            {addEntry}
          </View>
        ) : null}
      </ScrollView>
      <ConfirmDialog
        visible={!!letting}
        title={letting ? `Let ${letting.name} in?` : 'Let in?'}
        body={letting ? `Flat ${letting.flat} will be told, and today marked present.` : undefined}
        confirmLabel="Let in"
        testID="let-in-dialog"
        onConfirm={() => {
          if (letting) letIn.mutate(letting);
          setLetting(null);
        }}
        onCancel={() => setLetting(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 56, height: 56 },
});
