import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { formatWhen } from '@marzi/ui-core';
import {
  Banner,
  Button,
  ChipGroup,
  Screen,
  ScreenHeader,
  Stack,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { DateField } from '../../src/components/common/DateField';
import {
  CLEANINGS,
  cleaningLabel,
  HOUSEKEEPING_KEY,
} from '../../src/components/housekeeping/housekeeping';
import { api } from '../../src/lib/api';

const toList = () => router.replace('/housekeeping');
const back = () => (router.canGoBack() ? router.back() : toList());

type Body = { type: string; scheduledAt: string; notes?: string };

/** Booking a cleaning: what, when, and anything housekeeping should know. */
export default function NewHousekeepingScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState('');
  const [when, setWhen] = useState('');
  const [notes, setNotes] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const save = useMutation<unknown, Error, Body>({
    mutationFn: (body) => api.post('/housekeeping', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: HOUSEKEEPING_KEY });
      toast.show({
        tone: 'success',
        message: `Cleaning booked: ${cleaningLabel(body.type)}, ${formatWhen(new Date(body.scheduledAt))}.`,
      });
      toList();
    },
  });

  const typeError = type ? undefined : 'Choose what to clean.';
  let whenError: string | undefined;
  if (!when) whenError = 'Choose when.';
  else if (new Date(when).getTime() <= Date.now()) whenError = 'Choose a time from now on.';

  const submit = () => {
    setShowErrors(true);
    if (typeError || whenError) return;
    const words = notes.trim();
    save.mutate({ type, scheduledAt: when, ...(words ? { notes: words } : {}) });
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Book a cleaning" onBack={back} />}
      footer={
        <Button
          icon="calendar"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Book cleaning
        </Button>
      }
    >
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          What needs cleaning
        </Text>
        <ChipGroup
          accessibilityLabel="What needs cleaning"
          options={CLEANINGS}
          value={type ? [type] : []}
          onChange={(next) => next[0] && setType(next[0])}
        />
        {showErrors && typeError ? (
          <Text variant="caption" tone="destructive">
            {typeError}
          </Text>
        ) : null}
      </Stack>
      <Stack gap="xs">
        <DateField
          appearance="system"
          label="When"
          value={when}
          onChange={setWhen}
          mode="datetime"
          minimumDate={new Date()}
        />
        {showErrors && whenError ? (
          <Text variant="caption" tone="destructive">
            {whenError}
          </Text>
        ) : null}
      </Stack>
      <TextField
        label="Anything they should know? (optional)"
        value={notes}
        onChangeText={setNotes}
        placeholder="The balcony too, please"
        multiline
        lines={3}
        maxLength={500}
      />
      {save.isError ? (
        <Banner
          tone="danger"
          title="Not booked"
          body={`${save.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}
