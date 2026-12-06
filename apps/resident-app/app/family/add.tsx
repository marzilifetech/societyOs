import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { useToast } from '@marzi/ui-native';

import { FAMILY_KEY, type MemberBody } from '../../src/components/family/member';
import { MemberForm } from '../../src/components/family/MemberForm';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/family'));

/** Adding a family member; the form is shared with editing one. */
export default function AddFamilyMemberScreen() {
  const qc = useQueryClient();
  const toast = useToast();

  const save = useMutation<unknown, Error, MemberBody>({
    mutationFn: (body) => api.post('/family-members', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: FAMILY_KEY });
      toast.show({ tone: 'success', message: `${body.name} added.` });
      back();
    },
  });

  return (
    <MemberForm
      title="Add a family member"
      submitLabel="Add family member"
      pending={save.isPending}
      error={save.error}
      onBack={back}
      onSubmit={(body) => save.mutate(body)}
    />
  );
}
