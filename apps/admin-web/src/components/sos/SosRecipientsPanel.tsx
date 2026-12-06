'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  Heading,
  Text,
  TextField,
  TextLink,
  showToast,
} from '@marzi/ui-web';

import { PanelLoad } from '@/components/sos/PanelLoad';
import { api } from '@/lib/api';
import { canAddRecipient } from '@/lib/sos';

type SosRecipient = { id: string; name: string; phone: string; email?: string; role?: string };

const EMPTY = { name: '', phone: '', email: '', role: '' };

/**
 * People to call when there is an SOS, kept for the admin's reference.
 *
 * This list is not read when an alert is raised: SosService.trigger pushes to
 * admins, building admins and staff, and nothing calls or emails the people
 * here. The page used to say they were "notified (phone/email)", which on a
 * safety screen is the worst kind of wrong. It now says what is true.
 */
export function SosRecipientsPanel() {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [removing, setRemoving] = useState<SosRecipient | null>(null);

  const list = useQuery({
    queryKey: ['sos-recipients'],
    queryFn: () => api.get<SosRecipient[]>('/admin/sos/recipients'),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['sos-recipients'] });

  const add = useMutation({
    mutationFn: () =>
      api.post('/admin/sos/recipients', {
        name: draft.name.trim(),
        phone: draft.phone.trim(),
        email: draft.email.trim() || undefined,
        role: draft.role.trim() || undefined,
      }),
    onSuccess: () => {
      void refresh();
      showToast({ tone: 'success', message: `${draft.name.trim()} added to the call list.` });
      setDraft(EMPTY);
      setAdding(false);
    },
    onError: (err: unknown) =>
      showToast({
        tone: 'danger',
        message: (err as Error)?.message || 'Could not add them. Please try again.',
      }),
  });

  const remove = useMutation({
    mutationFn: (r: SosRecipient) => api.delete(`/admin/sos/recipients/${r.id}`),
    onSuccess: (_d, r) => {
      void refresh();
      showToast({ tone: 'success', message: `${r.name} removed from the call list.` });
    },
    onError: (err: unknown) =>
      showToast({
        tone: 'danger',
        message: (err as Error)?.message || 'Could not remove them. Please try again.',
      }),
  });

  const people = list.data ?? [];

  return (
    <Card padding="lg">
      <section aria-labelledby="recipients-heading" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Heading level={2} id="recipients-heading">
              SOS call list
            </Heading>
            <Text tone="muted">People to phone yourself when there is an SOS.</Text>
          </div>
          {!adding ? (
            <Button tone="outline" size="sm" icon={<Plus />} onPress={() => setAdding(true)}>
              Add a person
            </Button>
          ) : null}
        </div>

        <Banner
          tone="info"
          title="Nobody on this list is called or emailed automatically."
          body="An SOS alert goes to the phones of every admin, building admin and staff member. Keep this list for the people you will call yourself."
        />

        {adding ? (
          <div className="flex flex-col gap-4 rounded-control border border-card-border bg-band-subtle p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Name"
                required
                value={draft.name}
                onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
              />
              <TextField
                label="Phone number"
                required
                keyboardType="phone-pad"
                autoComplete="tel"
                value={draft.phone}
                onChangeText={(phone) => setDraft((d) => ({ ...d, phone }))}
              />
              <TextField
                label="Email (optional)"
                keyboardType="email-address"
                autoComplete="email"
                value={draft.email}
                onChangeText={(email) => setDraft((d) => ({ ...d, email }))}
              />
              <TextField
                label="Role (optional)"
                placeholder="For example: Society doctor"
                value={draft.role}
                onChangeText={(role) => setDraft((d) => ({ ...d, role }))}
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={!canAddRecipient(draft)}
                loading={add.isPending}
                onPress={() => add.mutate()}
              >
                Add to the list
              </Button>
              <Button
                tone="ghost"
                onPress={() => {
                  setAdding(false);
                  setDraft(EMPTY);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        <PanelLoad query={list} errorTitle="The call list could not be loaded.">
          {people.length === 0 ? (
            <Text tone="muted">No one on the list yet.</Text>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {people.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-control border border-card-border px-4 py-3"
                >
                  <div className="flex min-w-0 flex-col">
                    <Text as="span" variant="bodyStrong">
                      {r.name}
                      {r.role ? (
                        <Text as="span" variant="body" tone="muted">
                          {` · ${r.role}`}
                        </Text>
                      ) : null}
                    </Text>
                    <div className="flex flex-wrap gap-x-3">
                      <TextLink href={`tel:${r.phone.replace(/\s/g, '')}`}>{r.phone}</TextLink>
                      {r.email ? (
                        <Text as="span" variant="caption" tone="muted">
                          {r.email}
                        </Text>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    tone="ghost"
                    size="sm"
                    loading={remove.isPending && remove.variables?.id === r.id}
                    disabled={remove.isPending}
                    onPress={() => setRemoving(r)}
                    accessibilityLabel={`Remove ${r.name}`}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PanelLoad>
      </section>

      <ConfirmDialog
        visible={removing != null}
        title={`Remove ${removing?.name ?? 'this person'} from the call list?`}
        confirmLabel="Remove"
        cancelLabel="Keep them"
        destructive
        onConfirm={() => {
          if (removing) remove.mutate(removing);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}
