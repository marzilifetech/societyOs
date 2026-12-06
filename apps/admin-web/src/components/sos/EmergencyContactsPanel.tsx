'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Plus } from 'lucide-react';
import { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  Heading,
  Select,
  Text,
  TextField,
  showToast,
} from '@marzi/ui-web';

import { PanelLoad } from '@/components/sos/PanelLoad';
import { api } from '@/lib/api';
import {
  CONTACT_LABELS,
  contactError,
  parseEmergencyContacts,
  type EmergencyContact,
} from '@/lib/sos';

type ContactLabel = (typeof CONTACT_LABELS)[number];
type SocietyResponse = { id: string; config: Record<string, unknown> | null };

/**
 * The society's emergency numbers. Residents see them on the app's Security
 * screen and can call one in a tap.
 *
 * Each add or remove saves at once: there is no separate Save step to forget.
 * The list is the server's, never a local copy, and editing waits until the
 * society has loaded. The PATCH replaces the whole list, so saving over a list
 * that failed to load would have erased every number already there.
 */
export function EmergencyContactsPanel() {
  const qc = useQueryClient();
  const [label, setLabel] = useState<ContactLabel>('Medical');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [removing, setRemoving] = useState<EmergencyContact | null>(null);

  const society = useQuery({
    queryKey: ['society-info'],
    queryFn: () => api.get<SocietyResponse>('/admin/society'),
    retry: false,
  });
  const contacts = parseEmergencyContacts(society.data?.config);

  const save = useMutation({
    mutationFn: (next: { list: EmergencyContact[]; done: string }) =>
      api.patch('/admin/society', { config: { emergencyContacts: next.list } }),
    onSuccess: (_d, next) => {
      void qc.invalidateQueries({ queryKey: ['society-info'] });
      showToast({ tone: 'success', message: next.done });
    },
    onError: (err: unknown) =>
      showToast({
        tone: 'danger',
        message: (err as Error)?.message || 'The change was not saved. Please try again.',
      }),
  });

  const add = () => {
    const problem = contactError(phone);
    setError(problem ?? undefined);
    if (problem) return;
    const contact = { id: `c-${Date.now()}`, label, phone: phone.trim() };
    save.mutate(
      { list: [...contacts, contact], done: `${label} number saved. Residents can see it now.` },
      { onSuccess: () => setPhone('') },
    );
  };

  return (
    <Card padding="lg">
      <section aria-labelledby="contacts-heading" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Heading level={2} id="contacts-heading">
            Emergency numbers
          </Heading>
          <Text tone="muted">
            Residents see these on the Security screen of the app and can call one in a tap.
          </Text>
        </div>

        <PanelLoad
          query={society}
          errorTitle="The emergency numbers could not be loaded."
          errorBody="They are not shown here, so they cannot be changed until they load."
        >
          {contacts.length === 0 ? (
            <Banner
              tone="warning"
              title="No emergency numbers yet"
              body="Add your security desk first: residents are shown the Security number before any other."
            />
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {contacts.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-control border border-card-border px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Phone aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                    <div className="flex min-w-0 flex-col">
                      <Text as="span" variant="bodyStrong">
                        {c.label}
                      </Text>
                      <Text as="span" variant="caption" tone="muted">
                        {c.phone}
                      </Text>
                    </div>
                  </div>
                  <Button
                    tone="ghost"
                    size="sm"
                    disabled={save.isPending}
                    onPress={() => setRemoving(c)}
                    accessibilityLabel={`Remove ${c.label} ${c.phone}`}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid max-w-2xl gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-start">
            <Select<ContactLabel>
              label="Type"
              value={label}
              onChange={setLabel}
              options={CONTACT_LABELS.map((l) => ({ value: l, label: l }))}
            />
            <TextField
              label="Phone number"
              placeholder="108 or +91 98765 43210"
              keyboardType="phone-pad"
              autoComplete="tel"
              value={phone}
              error={error}
              onChangeText={(next) => {
                setPhone(next);
                if (error) setError(undefined);
              }}
            />
            <div className="sm:pt-7">
              <Button icon={<Plus />} loading={save.isPending} onPress={add}>
                Add number
              </Button>
            </div>
          </div>
        </PanelLoad>
      </section>

      <ConfirmDialog
        visible={removing != null}
        title={`Remove the ${removing?.label ?? ''} number?`}
        body={`${removing?.phone ?? ''} will no longer be shown to residents.`}
        confirmLabel="Remove number"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (removing) {
            save.mutate({
              list: contacts.filter((c) => c.id !== removing.id),
              done: `${removing.label} number removed.`,
            });
          }
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}
