import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth.store';

type Profile = {
  user?: { name?: string | null; email?: string | null; phone?: string | null };
};

const PROFILE_KEY = ['resident-profile'] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function nameError(name: string) {
  return name.trim().length < 2 ? 'Please enter your name, at least 2 letters.' : undefined;
}

function emailError(email: string) {
  const e = email.trim();
  return e && !EMAIL.test(e)
    ? 'Please enter a full email address, like name@example.com.'
    : undefined;
}

/**
 * Personal details. The server accepts any string as an email, so the
 * format is checked here; problems show under the field instead of a
 * greyed-out Save that never said why.
 */
export default function EditProfileScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const query = useQuery<Profile>({
    queryKey: PROFILE_KEY,
    queryFn: () => api.get<Profile>('/residents/me'),
  });
  const saved = query.data?.user;

  // Fill the form once. Re-seeding on every refetch threw away what the
  // resident had typed whenever the profile came back from the server.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !saved) return;
    seeded.current = true;
    setName(saved.name ?? '');
    setEmail(saved.email ?? '');
  }, [saved]);

  const mutation = useMutation<unknown, Error, { name: string; email: string | null | undefined }>({
    mutationFn: (body) => api.patch('/residents/me', body),
    onSuccess: async (_res, body) => {
      void qc.invalidateQueries({ queryKey: PROFILE_KEY });
      // Keep the signed-in copy in step: Home's first frame and Settings'
      // fallback read it, and kept the old name until the next sign-in.
      await useAuthStore.getState().updateUser({ name: body.name });
      toast.show({ tone: 'success', message: 'Saved. Your details are up to date.' });
      back();
    },
  });

  const errors = { name: nameError(name), email: emailError(email) };

  const submit = () => {
    setShowErrors(true);
    if (errors.name || errors.email) return;
    const nextEmail = email.trim();
    mutation.mutate({
      name: name.trim(),
      // An emptied field removes the email; sending nothing kept the old one.
      email: nextEmail || (saved?.email ? null : undefined),
    });
  };

  let body;
  if (query.isPending) {
    body = (
      <>
        <Skeleton height={84} radius={radiusRoles.card} />
        <Skeleton height={84} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    // Never offer an empty form to save over the real profile.
    body = (
      <ErrorState
        body="Your details could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else {
    body = (
      <>
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          autoComplete="name"
          error={showErrors ? errors.name : undefined}
        />
        <TextField
          label="Email (optional)"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          // Stops iOS and Android offering the resident's phone number here.
          autoComplete="email"
          error={showErrors ? errors.email : undefined}
        />

        {saved?.phone ? (
          <Card>
            <View style={styles.gap}>
              <Text variant="caption" tone="muted">
                Phone
              </Text>
              <Text variant="bodyStrong">{saved.phone}</Text>
              <Text variant="caption" tone="muted">
                You sign in with this number. To change it, ask your society office.
              </Text>
            </View>
          </Card>
        ) : null}

        {mutation.isError ? (
          <Banner
            tone="danger"
            title="Your details were not saved"
            body={`${mutation.error.message || 'Something went wrong.'} Please try again.`}
          />
        ) : null}
      </>
    );
  }

  const ready = !query.isPending && !(query.isError && !query.data);

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Personal details" onBack={back} />}
      footer={
        ready ? (
          <Button
            fullWidth
            loading={mutation.isPending}
            disabled={mutation.isPending}
            onPress={submit}
          >
            Save changes
          </Button>
        ) : undefined
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 4 },
});
