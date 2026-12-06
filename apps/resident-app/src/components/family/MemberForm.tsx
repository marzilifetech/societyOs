import { type ReactNode, useState } from 'react';

import {
  Banner,
  Button,
  Card,
  ChipGroup,
  Screen,
  ScreenHeader,
  Stack,
  SwitchRow,
  Text,
  TextField,
} from '@marzi/ui-native';

import {
  BLOOD_GROUPS,
  NOT_SURE,
  RELATIONSHIPS,
  type FamilyMember,
  type MemberBody,
} from './member';
import { DateField } from '../common/DateField';

/**
 * Adding or editing a family member: one form, so the two cannot drift.
 * Errors are said under each field after the first try, instead of an alert
 * per missing field. An emergency contact needs a number, since the point is
 * to call them.
 */
export function MemberForm({
  title,
  initial,
  submitLabel,
  pending,
  error,
  onBack,
  onSubmit,
  children,
}: {
  title: string;
  initial?: FamilyMember;
  submitLabel: string;
  pending: boolean;
  error: Error | null;
  onBack: () => void;
  onSubmit: (body: MemberBody) => void;
  /** Below the form, e.g. Remove. */
  children?: ReactNode;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [relationship, setRelationship] = useState(initial?.relationship ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(initial?.dateOfBirth?.slice(0, 10) ?? '');
  const [bloodGroup, setBloodGroup] = useState(initial?.bloodGroup || NOT_SURE);
  const [emergency, setEmergency] = useState(initial?.isEmergencyContact ?? false);
  const [showErrors, setShowErrors] = useState(false);

  const digits = phone.replace(/\D/g, '');
  const errors = {
    name: name.trim().length < 2 ? 'Enter their name.' : undefined,
    relationship: relationship ? undefined : 'Choose how they are related to you.',
    phone:
      (digits.length > 0 && (digits.length < 10 || digits.length > 13)
        ? 'Enter a phone number with 10 digits.'
        : undefined) ??
      (emergency && digits.length === 0
        ? 'Add their phone number to make them an emergency contact.'
        : undefined),
  };

  const submit = () => {
    setShowErrors(true);
    if (errors.name || errors.relationship || errors.phone) return;
    onSubmit({
      name: name.trim(),
      relationship,
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(bloodGroup !== NOT_SURE ? { bloodGroup } : {}),
      isEmergencyContact: emergency,
    });
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title={title} onBack={onBack} />}
      footer={
        <Button icon="checkmark" fullWidth loading={pending} disabled={pending} onPress={submit}>
          {submitLabel}
        </Button>
      }
    >
      <TextField
        label="Full name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        maxLength={100}
        error={showErrors ? errors.name : undefined}
      />

      <Stack gap="sm">
        <Text variant="bodyStrong">Relationship</Text>
        <ChipGroup
          accessibilityLabel="Relationship"
          options={RELATIONSHIPS}
          value={relationship ? [relationship] : []}
          onChange={(next) => next[0] && setRelationship(next[0])}
        />
        {showErrors && errors.relationship ? (
          <Text variant="body" tone="destructive">
            {errors.relationship}
          </Text>
        ) : null}
      </Stack>

      <TextField
        label="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={20}
        error={showErrors ? errors.phone : undefined}
      />

      <DateField
        appearance="system"
        label="Date of birth (optional)"
        value={dateOfBirth}
        onChange={setDateOfBirth}
        mode="date"
        maximumDate={new Date()}
      />

      <Stack gap="sm">
        <Text variant="bodyStrong">Blood group</Text>
        <ChipGroup
          accessibilityLabel="Blood group"
          options={BLOOD_GROUPS}
          value={[bloodGroup]}
          onChange={(next) => next[0] && setBloodGroup(next[0])}
        />
      </Stack>

      <Card padding="none">
        <SwitchRow
          label="Emergency contact"
          description="Listed first on your Emergency contacts screen, to call in one tap."
          value={emergency}
          onValueChange={setEmergency}
        />
      </Card>

      {error ? (
        <Banner
          tone="danger"
          title="Not saved"
          body={`${error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}

      {children}
    </Screen>
  );
}
