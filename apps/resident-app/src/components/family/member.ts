export type FamilyMember = {
  id: string;
  name: string;
  relationship: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
  isEmergencyContact: boolean;
};

/** What the add and edit forms send. */
export type MemberBody = {
  name: string;
  relationship: string;
  phone?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  isEmergencyContact: boolean;
};

export const FAMILY_KEY = ['family-members'] as const;

export const RELATIONSHIPS = ['Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'].map(
  (r) => ({ value: r, label: r }),
);

/** "Not sure" is sent as no blood group. */
export const NOT_SURE = 'NOT_SURE';
export const BLOOD_GROUPS = [
  ...['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((g) => ({ value: g, label: g })),
  { value: NOT_SURE, label: 'Not sure' },
];

/** "Son · Blood group B+". */
export const memberSummary = (m: FamilyMember) =>
  [m.relationship, m.bloodGroup ? `Blood group ${m.bloodGroup}` : null].filter(Boolean).join(' · ');

/** Family marked as emergency contacts who can be called: they have a number. */
export const emergencyFamily = (members: FamilyMember[] | undefined) =>
  (members ?? []).filter((m) => m.isEmergencyContact && m.phone?.trim());
