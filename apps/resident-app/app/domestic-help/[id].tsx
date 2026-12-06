import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatINR } from '@marzi/ui-core';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { AttendanceMonth } from '../../src/components/domestic-help/AttendanceMonth';
import { api } from '../../src/lib/api';
import { attendanceByDate, type AttendanceRow } from '../../src/utils/attendance';
import { domesticHelpRoleLabel } from '../../src/utils/labels';

type DomHelper = {
  id: string;
  name: string;
  role: string;
  phone?: string | null;
  gateAccess?: boolean;
  lastPayment?: { amount: number; date: string } | null;
  /** Last 30 attendance rows, newest first. */
  attendance?: AttendanceRow[];
};

/** LogSalaryPaymentDto's ceiling. */
const MAX_AMOUNT = 10_000_000;

const back = () => (router.canGoBack() ? router.back() : router.replace('/domestic-help'));

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function DomesticHelpDetailScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [noting, setNoting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const query = useQuery<DomHelper>({
    queryKey: ['domestic-help', id],
    queryFn: () => api.get<DomHelper>(`/domestic-help/${id}`),
  });
  const helper = query.data;

  const remove = useMutation<unknown, Error, string>({
    mutationFn: () => api.delete(`/domestic-help/${id}`),
    onSuccess: (_res, name) => {
      void qc.invalidateQueries({ queryKey: ['domestic-help'] });
      toast.show({ tone: 'success', message: `${name} was removed.` });
      back();
    },
    onError: (err, name) =>
      toast.show({
        tone: 'danger',
        message: `${name} was not removed. ${err.message || 'Please try again.'}`,
      }),
  });

  let body;
  if (query.isPending) {
    body = (
      <>
        <Skeleton height={110} radius={radiusRoles.card} />
        <Skeleton height={260} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !helper) {
    body = (
      <ErrorState
        body="These details could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (helper) {
    body = (
      <>
        <Card>
          <View style={styles.identity}>
            <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
              <Ionicons name="person" size={28} color={ds.colors['primary-ink']} />
            </View>
            <View style={styles.flex1}>
              <Text variant="bodyStrong">{domesticHelpRoleLabel(helper.role)}</Text>
              {helper.phone ? (
                <Text variant="body" tone="muted">
                  {helper.phone}
                </Text>
              ) : null}
              <StatusChip tone={helper.gateAccess ? 'success' : 'neutral'}>
                {helper.gateAccess ? 'Gate access on' : 'No gate access'}
              </StatusChip>
            </View>
          </View>
        </Card>

        <AttendanceMonth attendance={attendanceByDate(helper.attendance)} />
        <Text variant="caption" tone="muted">
          Mark today’s attendance from the Domestic help list.
        </Text>

        <Card>
          <View style={styles.gap}>
            <Text variant="headline">Salary</Text>
            <Text variant="body" tone="muted">
              {helper.lastPayment
                ? `Last paid ${formatINR(helper.lastPayment.amount)} on ${shortDate(helper.lastPayment.date)}.`
                : 'No payment noted yet.'}
            </Text>
            <Button tone="secondary" icon="cash-outline" fullWidth onPress={() => setNoting(true)}>
              Note a payment
            </Button>
          </View>
        </Card>

        <Button
          tone="destructive"
          icon="trash-outline"
          fullWidth
          loading={remove.isPending}
          disabled={remove.isPending}
          onPress={() => setConfirmRemove(true)}
        >
          {`Remove ${helper.name}`}
        </Button>

        <SalarySheet id={helper.id} visible={noting} onClose={() => setNoting(false)} />
        <ConfirmDialog
          testID="remove-dialog"
          visible={confirmRemove}
          destructive
          title={`Remove ${helper.name}?`}
          body={`This also deletes ${helper.name}’s attendance and payment records. It cannot be undone.`}
          confirmLabel="Remove"
          cancelLabel="Keep"
          onConfirm={() => {
            setConfirmRemove(false);
            remove.mutate(helper.name);
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader variant="large" title={helper?.name ?? 'Domestic help'} onBack={back} />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}

/**
 * A note of salary paid to the helper, by the resident, outside the app.
 * No money moves here; it is the resident's own record.
 */
function SalarySheet({
  id,
  visible,
  onClose,
}: {
  id: string;
  visible: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [problem, setProblem] = useState<string | undefined>();

  const save = useMutation<unknown, Error, number>({
    mutationFn: (rupees) => api.post(`/domestic-help/${id}/salary`, { amount: rupees }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['domestic-help', id] });
      void qc.invalidateQueries({ queryKey: ['domestic-help'] });
      toast.show({ tone: 'success', message: 'Payment noted.' });
      close();
    },
  });

  function close() {
    setAmount('');
    setProblem(undefined);
    save.reset();
    onClose();
  }

  const submit = () => {
    const digits = amount.replace(/[,\s₹]/g, '');
    const rupees = /^\d+$/.test(digits) ? Number(digits) : NaN;
    if (!(rupees > 0 && rupees <= MAX_AMOUNT)) {
      setProblem('Enter the amount paid, in whole rupees, like 6500.');
      return;
    }
    setProblem(undefined);
    save.mutate(rupees);
  };

  return (
    <BottomSheet
      testID="salary-sheet"
      visible={visible}
      title="Note a payment"
      onClose={close}
      closeLabel="Cancel"
    >
      <View style={styles.sheet}>
        <TextField
          label="Amount paid (₹)"
          value={amount}
          onChangeText={setAmount}
          placeholder="6500"
          keyboardType="number-pad"
          error={problem}
          hint="What you paid them, for your own record."
        />
        {save.isError ? (
          <Banner
            tone="danger"
            title="Not saved"
            body={`${save.error.message || 'Something went wrong.'} Please try again.`}
          />
        ) : null}
        <Button fullWidth loading={save.isPending} disabled={save.isPending} onPress={submit}>
          Save payment
        </Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1, gap: 4, alignItems: 'flex-start' },
  gap: { gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: { gap: 16 },
});
