import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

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
  DOCUMENTS,
  documentLabel,
  OTHER,
  REQUESTS_KEY,
} from '../../src/components/documents/document';
import { api } from '../../src/lib/api';

const toList = () => router.replace('/documents');
const back = () => (router.canGoBack() ? router.back() : toList());

type Body = { type: string; notes?: string; requiredBy?: string };

/**
 * Asking the office for a document: which one, what it is for, and by when.
 * The date was always kept by the server and never asked for.
 */
export default function NewDocumentScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState('');
  const [notes, setNotes] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const save = useMutation<unknown, Error, Body>({
    mutationFn: (body) => api.post('/document-requests', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: REQUESTS_KEY });
      toast.show({ tone: 'success', message: `Request sent: ${documentLabel(body.type)}.` });
      toList();
    },
  });

  const purpose = notes.trim();
  let typeError: string | undefined;
  if (!type) typeError = 'Choose a document.';
  const notesError = type === OTHER && !purpose ? 'Say which document you need.' : undefined;

  const submit = () => {
    setShowErrors(true);
    if (typeError || notesError) return;
    save.mutate({
      type,
      ...(purpose ? { notes: purpose } : {}),
      ...(neededBy ? { requiredBy: neededBy } : {}),
    });
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Request a document" onBack={back} />}
      footer={
        <Button
          icon="send"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Send request
        </Button>
      }
    >
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Document
        </Text>
        <ChipGroup
          accessibilityLabel="Document"
          options={DOCUMENTS}
          value={type ? [type] : []}
          onChange={(next) => next[0] && setType(next[0])}
        />
        {showErrors && typeError ? (
          <Text variant="caption" tone="destructive">
            {typeError}
          </Text>
        ) : null}
      </Stack>
      <TextField
        label={type === OTHER ? 'Which document, and what for?' : 'What is it for? (optional)'}
        value={notes}
        onChangeText={setNotes}
        placeholder={type === OTHER ? 'A copy of the building plan, for the bank' : 'Bank loan'}
        multiline
        lines={3}
        maxLength={500}
        error={showErrors ? notesError : undefined}
      />
      <DateField
        appearance="system"
        label="Needed by (optional)"
        value={neededBy}
        onChange={setNeededBy}
        mode="date"
        minimumDate={new Date()}
      />
      {save.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${save.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}
