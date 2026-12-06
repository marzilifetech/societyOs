import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  useToast,
} from '@marzi/ui-native';

import { FAMILY_KEY, type FamilyMember, type MemberBody } from '../../src/components/family/member';
import { MemberForm } from '../../src/components/family/MemberForm';
import { api } from '../../src/lib/api';

const toList = () => router.replace('/family');
const back = () => (router.canGoBack() ? router.back() : toList());

/**
 * Changing or removing a family member — neither was possible before. The
 * server has no single-member read, so the member comes from the list.
 */
export default function EditFamilyMemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  const query = useQuery({
    queryKey: FAMILY_KEY,
    queryFn: () => api.get<FamilyMember[]>('/family-members'),
  });
  const member = query.data?.find((m) => m.id === id);

  const save = useMutation<unknown, Error, MemberBody>({
    mutationFn: (body) => api.patch(`/family-members/${id}`, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: FAMILY_KEY });
      toast.show({ tone: 'success', message: 'Saved.' });
      back();
    },
  });

  const remove = useMutation<unknown, Error, FamilyMember>({
    mutationFn: (m) => api.delete(`/family-members/${m.id}`),
    onSuccess: (_res, m) => {
      void qc.invalidateQueries({ queryKey: FAMILY_KEY });
      toast.show({ tone: 'success', message: `${m.name} removed.` });
      toList();
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not removed. ${err.message || 'Please try again.'}` }),
  });

  if (!member) {
    let body;
    if (query.isPending) body = <Skeleton height={320} radius={radiusRoles.card} />;
    else if (query.isError) {
      body = (
        <ErrorState
          body="This family member could not be loaded. Please try again."
          onRetry={() => void query.refetch()}
        />
      );
    } else {
      body = (
        <EmptyState
          icon="people-outline"
          title="This family member is no longer listed"
          body="They may have been removed already."
          action={{ label: 'See your family', onPress: toList }}
        />
      );
    }
    return (
      <Screen header={<ScreenHeader variant="large" title="Family member" onBack={back} />}>
        {body}
      </Screen>
    );
  }

  return (
    <MemberForm
      key={member.id}
      title={member.name}
      initial={member}
      submitLabel="Save changes"
      pending={save.isPending}
      error={save.error}
      onBack={back}
      onSubmit={(body) => save.mutate(body)}
    >
      <Button
        tone="destructive"
        icon="trash-outline"
        fullWidth
        accessibilityLabel={`Remove ${member.name}`}
        loading={remove.isPending}
        disabled={remove.isPending}
        onPress={() => setConfirming(true)}
      >
        Remove from family
      </Button>
      <ConfirmDialog
        testID="remove-member-dialog"
        visible={confirming}
        title={`Remove ${member.name}?`}
        body="They will no longer be listed under your home or as an emergency contact."
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        onConfirm={() => {
          setConfirming(false);
          remove.mutate(member);
        }}
        onCancel={() => setConfirming(false)}
      />
    </MemberForm>
  );
}
