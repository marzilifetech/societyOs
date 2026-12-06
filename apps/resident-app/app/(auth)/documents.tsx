import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  TextField,
  useToast,
} from '@marzi/ui-native';

import {
  AADHAAR,
  maskAadhaar,
  NO_UPLOAD,
  PAN,
  type UploadState,
} from '../../src/components/onboarding/kyc';
import { UploadCard } from '../../src/components/onboarding/UploadCard';
import { api } from '../../src/lib/api';

const toHomeDetails = () => router.replace('/(auth)/profile-setup');
const toWaiting = () => router.replace('/(auth)/pending-approval');
const back = () => (router.canGoBack() ? router.back() : toWaiting());
const isNotFound = (e: unknown) => (e as { status?: number } | null)?.status === 404;

/** What is missing from a photo, once the resident has tried to send. */
function photoMissing(state: UploadState, what: string): string | undefined {
  if (state.key) return undefined;
  return state.uploading ? 'Still uploading — a moment.' : `Add a photo of your ${what}.`;
}

/**
 * A new resident's ID documents: Aadhaar and PAN numbers and three photos,
 * uploaded privately for the society office. Each item says what it needs
 * when "Send" is pressed; the button used to grey out without a word. A
 * check that merely failed is no longer read as "finish home details first".
 */
export default function OnboardingDocumentsScreen() {
  const toast = useToast();
  const profile = useQuery({
    queryKey: ['resident-profile-doc-guard'],
    queryFn: () => api.get<{ id: string }>('/residents/me'),
    retry: false,
    staleTime: 60_000,
  });

  const [aadhaar, setAadhaar] = useState<UploadState>(NO_UPLOAD);
  const [pan, setPan] = useState<UploadState>(NO_UPLOAD);
  const [addressProof, setAddressProof] = useState<UploadState>(NO_UPLOAD);
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [editingAadhaar, setEditingAadhaar] = useState(false);
  const [panNumber, setPanNumber] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const send = useMutation<unknown, Error, Record<string, string>>({
    mutationFn: (body) => api.post('/residents/documents', body),
    onSuccess: () => {
      toast.show({
        tone: 'success',
        message: 'Documents sent. The society office will check them.',
      });
      toWaiting();
    },
  });

  const errors = {
    aadhaarNumber: AADHAAR.test(aadhaarNumber) ? undefined : 'Enter the 12 digits of your Aadhaar.',
    panNumber: PAN.test(panNumber) ? undefined : 'Enter your PAN, like ABCDE1234F.',
    aadhaar: photoMissing(aadhaar, 'Aadhaar'),
    pan: photoMissing(pan, 'PAN card'),
    addressProof: photoMissing(addressProof, 'address proof'),
  };
  const shown = (e?: string) => (showErrors ? e : undefined);

  const submit = () => {
    setShowErrors(true);
    if (Object.values(errors).some(Boolean)) return;
    send.mutate({
      aadhaarNumber,
      aadhaarUrl: aadhaar.key,
      panNumber,
      panUrl: pan.key,
      addressProofUrl: addressProof.key,
    });
  };

  const header = (
    <ScreenHeader
      variant="large"
      title="ID documents"
      subtitle="Kept private, for the society office to check who you are."
      onBack={back}
    />
  );

  if (!profile.data) {
    let body;
    if (profile.isPending) body = <Skeleton height={200} radius={radiusRoles.card} />;
    else if (isNotFound(profile.error)) {
      body = (
        <EmptyState
          icon="home-outline"
          title="Add your home details first"
          body="Your flat, whether you own or rent, and an emergency contact. It takes a minute."
          action={{ label: 'Add home details', onPress: toHomeDetails }}
        />
      );
    } else {
      body = (
        <ErrorState
          body="Your details could not be checked just now."
          onRetry={() => void profile.refetch()}
        />
      );
    }
    return <Screen header={header}>{body}</Screen>;
  }

  let aadhaarShown = aadhaarNumber;
  if (!editingAadhaar && AADHAAR.test(aadhaarNumber)) aadhaarShown = maskAadhaar(aadhaarNumber);

  return (
    <Screen
      header={header}
      footer={
        <Button
          icon="send"
          fullWidth
          loading={send.isPending}
          disabled={send.isPending}
          onPress={submit}
        >
          Send documents
        </Button>
      }
    >
      <TextField
        label="Aadhaar number"
        hint="12 digits"
        value={aadhaarShown}
        onChangeText={(t) => setAadhaarNumber(t.replace(/\D/g, '').slice(0, 12))}
        onFocus={() => setEditingAadhaar(true)}
        onBlur={() => setEditingAadhaar(false)}
        keyboardType="number-pad"
        autoComplete="off"
        error={shown(errors.aadhaarNumber)}
      />
      <TextField
        label="PAN"
        hint="10 characters, like ABCDE1234F"
        value={panNumber}
        onChangeText={(t) =>
          setPanNumber(
            t
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '')
              .slice(0, 10),
          )
        }
        autoComplete="off"
        error={shown(errors.panNumber)}
      />
      <UploadCard
        label="Aadhaar photo"
        description="The front, with every word clear."
        state={aadhaar}
        onChange={setAadhaar}
        missing={shown(errors.aadhaar)}
      />
      <UploadCard
        label="PAN card photo"
        description="A clear photo of the card."
        state={pan}
        onChange={setPan}
        missing={shown(errors.pan)}
      />
      <UploadCard
        label="Address proof"
        description="A utility bill, bank statement or property document."
        state={addressProof}
        onChange={setAddressProof}
        missing={shown(errors.addressProof)}
      />
      {send.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${send.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
      <Button tone="outline" fullWidth onPress={toWaiting}>
        Skip for now
      </Button>
    </Screen>
  );
}
