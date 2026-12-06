import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, ChipGroup, DateField, Text, TextField, useToast } from '@marzi/ui-native';

import { StepHeading, TaskActionFrame } from '../../src/components/task/TaskActionFrame';
import { api } from '../../src/lib/api';
import i18nInstance from '../../src/lib/i18n';
import {
  LEAVE_TYPES,
  type LeaveType,
  fetchLeaveBalance,
  leaveDays,
  remainingOf,
  todayIst,
} from '../../src/lib/leave';

const MIN_REASON = 10;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function initialType(param: string | undefined): LeaveType | null {
  return LEAVE_TYPES.find((t) => t.value === param)?.value ?? null;
}

export default function LeaveRequestScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const qc = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ type?: string }>();
  const today = todayIst();

  const [leaveType, setLeaveType] = useState<LeaveType | null>(() => initialType(params.type));
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState('');

  const { data: balance } = useQuery({ queryKey: ['leave-balance'], queryFn: fetchLeaveBalance });

  const mutation = useMutation({
    /**
     * Canonical field names. This once posted `{ leaveType, fromDate, toDate }`
     * — the shape of the ADMIN list response — and the API, which validates
     * with `forbidNonWhitelisted`, refused every request. It accepts both now,
     * for builds already in the field; this sends the canonical one.
     */
    mutationFn: () =>
      api.post('/staff/leave', {
        type: leaveType,
        startDate: fromDate,
        endDate: toDate,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['leave-history'] });
      void qc.invalidateQueries({ queryKey: ['leave-balance'] });
      toast.show({ message: 'Leave request sent to your supervisor.', tone: 'success' });
      router.replace('/leave/history');
    },
  });

  const days = leaveDays(fromDate, toDate);
  const label = LEAVE_TYPES.find((lt) => lt.value === leaveType)?.label ?? '';
  const left = leaveType ? remainingOf(balance, leaveType) : null;
  const balanceOk = left === null || left >= days;

  const fromError = fromDate < today ? 'Pick a day that hasn’t passed yet.' : null;
  const toError = toDate < fromDate ? 'The last day can’t be before the first.' : null;
  const reasonOk = reason.trim().length >= MIN_REASON;

  let hint: string | null = null;
  if (!leaveType) hint = 'Choose the type of leave.';
  else if (fromError || toError) hint = 'Check the dates.';
  else if (!balanceOk) hint = 'Not enough leave left for these dates.';
  else if (!reasonOk) hint = 'Write a reason: at least 10 letters.';

  let summary: string | null = null;
  if (leaveType && !toError) {
    if (left === null) summary = `${plural(days, 'day')} of leave.`;
    else if (left === 0) summary = `No ${label} days left this year.`;
    else if (!balanceOk) summary = `Only ${plural(left, `${label} day`)} left this year.`;
    else
      summary = `${plural(days, 'day')} of leave. ${plural(left - days, `${label} day`)} left after this.`;
  }

  const failure = mutation.error;

  return (
    <TaskActionFrame
      testID="staff-leave-new"
      title={t('leave.requestTitle')}
      action={{
        label: 'Send request',
        icon: 'send',
        onPress: () => mutation.mutate(),
        disabled: hint !== null || mutation.isPending,
        loading: mutation.isPending,
      }}
      error={
        failure
          ? {
              title: 'Request not sent',
              body:
                failure instanceof Error && failure.message ? failure.message : 'Please try again.',
            }
          : null
      }
      hint={hint}
    >
      <StepHeading title="Type of leave" />
      <ChipGroup<LeaveType>
        accessibilityLabel="Type of leave"
        options={LEAVE_TYPES}
        value={leaveType ? [leaveType] : []}
        onChange={(next) => setLeaveType(next[0] ?? null)}
      />

      <StepHeading title="Dates" />
      <View style={styles.dates}>
        <View style={styles.flex1}>
          <DateField
            appearance="system"
            label="First day"
            value={fromDate}
            onChange={(v) => {
              setFromDate(v);
              if (v > toDate) setToDate(v);
            }}
            minimumDate={new Date()}
            error={fromError}
          />
        </View>
        <View style={styles.flex1}>
          <DateField
            appearance="system"
            label="Last day"
            value={toDate}
            onChange={setToDate}
            minimumDate={new Date(fromDate)}
            error={toError}
          />
        </View>
      </View>

      {summary ? (
        <Card variant="tinted" tint={balanceOk ? 'info' : 'warning'} padding="md">
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {summary}
          </Text>
        </Card>
      ) : null}

      <TextField
        label="Reason"
        value={reason}
        onChangeText={setReason}
        placeholder="e.g. Family wedding in the village"
        hint="Your supervisor reads this before approving."
        maxLength={500}
        multiline
        lines={4}
      />
    </TaskActionFrame>
  );
}

const styles = StyleSheet.create({
  dates: { flexDirection: 'row', gap: 12 },
  flex1: { flex: 1 },
});
