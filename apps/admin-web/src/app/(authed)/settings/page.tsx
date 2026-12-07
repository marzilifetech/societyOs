'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import {
  Button,
  Card,
  Checkbox,
  Heading,
  PageHeader,
  Skeleton,
  SwitchRow,
  Text,
  TextField,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { toNumericConfig } from '@/lib/society-settings';
import { useAuthStore } from '@/store/auth.store';

interface Society {
  id: string;
  name: string;
  address: string;
  city: string;
  pincode: string;
  config: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  showInDirectory: boolean;
}

interface ContactForm {
  contactEmail: string;
  contactPhone: string;
}

const FEATURE_FLAGS = [
  { key: 'canteen', label: 'Canteen' },
  { key: 'events', label: 'Events' },
  { key: 'medical', label: 'Medical' },
  { key: 'preOrders', label: 'Pre-Orders' },
  { key: 'propertyListings', label: 'Property Listings' },
  { key: 'travelPause', label: 'Travel Pause' },
] as const;

type FeatureKey = (typeof FEATURE_FLAGS)[number]['key'];

const BILLING_FIELDS = [
  { key: 'baseMaintenance', label: 'Base Maintenance (₹)' },
  { key: 'parking', label: 'Parking (₹)' },
  { key: 'water', label: 'Water (₹)' },
  { key: 'amenity', label: 'Amenity Charges (₹)' },
  { key: 'penaltyPerDay', label: 'Penalty / day (₹)' },
] as const;

type BillingKey = (typeof BILLING_FIELDS)[number]['key'];

const SLA_FIELDS = [
  { key: 'Plumbing', label: 'Plumbing (hours)' },
  { key: 'Electrical', label: 'Electrical (hours)' },
  { key: 'Cleaning', label: 'Cleaning (hours)' },
  { key: 'Carpentry', label: 'Carpentry (hours)' },
  { key: 'Security', label: 'Security (hours)' },
  { key: 'Other', label: 'Other (hours)' },
] as const;

type SlaKey = (typeof SLA_FIELDS)[number]['key'];

const SLA_DEFAULTS: Record<SlaKey, string> = {
  Plumbing: '4',
  Electrical: '2',
  Cleaning: '8',
  Carpentry: '24',
  Security: '1',
  Other: '12',
};

function readConfig<T>(
  config: Record<string, unknown> | null | undefined,
  key: string,
  fallback: T,
): T {
  if (!config || typeof config !== 'object') return fallback;
  const v = (config as Record<string, unknown>)[key];
  return (v ?? fallback) as T;
}

/** One settings card: a heading, its fields, and its own Save. */
function Section({
  title,
  description,
  children,
  saveLabel,
  saved,
  saving,
  onSave,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  saveLabel: string;
  saved: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <Card>
      <section className="flex flex-col gap-4" aria-label={title}>
        <div className="flex flex-col gap-1">
          <Heading level={2}>{title}</Heading>
          {description ? (
            <Text variant="caption" tone="muted">
              {description}
            </Text>
          ) : null}
        </div>
        {children}
        <div>
          <Button tone={saved ? 'outline' : 'primary'} loading={saving} onPress={onSave}>
            {saved ? 'Saved' : saveLabel}
          </Button>
        </div>
      </section>
    </Card>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const [features, setFeatures] = useState<Record<FeatureKey, boolean>>(
    Object.fromEntries(FEATURE_FLAGS.map((f) => [f.key, true])) as Record<FeatureKey, boolean>,
  );
  const [billing, setBilling] = useState<Record<BillingKey, string>>(
    Object.fromEntries(BILLING_FIELDS.map((f) => [f.key, ''])) as Record<BillingKey, string>,
  );
  const [contact, setContact] = useState<ContactForm>({ contactEmail: '', contactPhone: '' });
  const [profile, setProfile] = useState({
    name: '',
    address: '',
    city: '',
    pincode: '',
    showInDirectory: false,
  });
  const [profileSaved, setProfileSaved] = useState(false);
  const [sla, setSla] = useState<Record<SlaKey, string>>({ ...SLA_DEFAULTS });
  const [contactSaved, setContactSaved] = useState(false);
  const [featuresSaved, setFeaturesSaved] = useState(false);
  const [billingSaved, setBillingSaved] = useState(false);
  const [slaSaved, setSlaSaved] = useState(false);

  const { data: society, isLoading } = useQuery({
    queryKey: ['society-info'],
    queryFn: () => api.get<Society>('/admin/society'),
    retry: false,
  });

  // Hydrate state from society once loaded
  useEffect(() => {
    if (!society) return;
    const cfg = society.config ?? null;
    const featureCfg = readConfig<Record<string, unknown>>(cfg, 'features', {});
    setFeatures((prev) => {
      const next = { ...prev };
      for (const f of FEATURE_FLAGS) {
        const v = featureCfg[f.key];
        if (typeof v === 'boolean') next[f.key] = v;
      }
      return next;
    });
    const billingCfg = readConfig<Record<string, unknown>>(cfg, 'billing', {});
    setBilling((prev) => {
      const next = { ...prev };
      for (const f of BILLING_FIELDS) {
        const v = billingCfg[f.key];
        if (v != null && v !== '') next[f.key] = String(v);
      }
      return next;
    });
    setContact({
      contactEmail: readConfig<string>(cfg, 'contactEmail', ''),
      contactPhone: readConfig<string>(cfg, 'contactPhone', ''),
    });
    setProfile({
      name: society.name ?? '',
      address: society.address ?? '',
      city: society.city ?? '',
      pincode: society.pincode ?? '',
      showInDirectory: society.showInDirectory ?? false,
    });
    const slaCfg = readConfig<Record<string, unknown>>(cfg, 'slaConfig', {});
    setSla((prev) => {
      const next = { ...prev };
      for (const f of SLA_FIELDS) {
        const v = slaCfg[f.key];
        if (v != null && v !== '') next[f.key] = String(v);
      }
      return next;
    });
  }, [society]);

  const profileMutation = useMutation({
    mutationFn: () => api.patch('/admin/society', profile),
    onSuccess: () => {
      setProfileSaved(true);
      qc.invalidateQueries({ queryKey: ['society-info'] });
      toast.success('Society profile saved');
      setTimeout(() => setProfileSaved(false), 2000);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const contactMutation = useMutation({
    mutationFn: (data: ContactForm) =>
      api.patch('/admin/society', {
        contactEmail: data.contactEmail.trim(),
        contactPhone: data.contactPhone.trim(),
      }),
    onSuccess: () => {
      setContactSaved(true);
      qc.invalidateQueries({ queryKey: ['society-info'] });
      toast.success('Contact details saved');
      setTimeout(() => setContactSaved(false), 2000);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const featuresMutation = useMutation({
    mutationFn: (data: Record<FeatureKey, boolean>) =>
      api.patch('/admin/society', { config: { features: data } }),
    onSuccess: () => {
      setFeaturesSaved(true);
      qc.invalidateQueries({ queryKey: ['society-info'] });
      toast.success('Feature flags saved');
      setTimeout(() => setFeaturesSaved(false), 2000);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const billingMutation = useMutation({
    mutationFn: (data: Record<BillingKey, string>) =>
      api.patch('/admin/society', {
        config: { billing: toNumericConfig(data, 'Invalid value') },
      }),
    onSuccess: () => {
      setBillingSaved(true);
      qc.invalidateQueries({ queryKey: ['society-info'] });
      toast.success('Billing config saved');
      setTimeout(() => setBillingSaved(false), 2000);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const slaMutation = useMutation({
    mutationFn: (data: Record<SlaKey, string>) =>
      api.patch('/admin/society', {
        config: { slaConfig: toNumericConfig(data, 'Invalid SLA value') },
      }),
    onSuccess: () => {
      setSlaSaved(true);
      qc.invalidateQueries({ queryKey: ['society-info'] });
      toast.success('SLA config saved');
      setTimeout(() => setSlaSaved(false), 2000);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function setFeature(name: FeatureKey, on: boolean) {
    setFeatures((f) => ({ ...f, [name]: on }));
  }

  const infoRows = [
    { key: 'name' as const, label: 'Name' },
    { key: 'address' as const, label: 'Address' },
    { key: 'city' as const, label: 'City' },
    { key: 'pincode' as const, label: 'Pincode' },
  ];

  return (
    <div className="flex max-w-3xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader title="Settings" description="Your society's details, features and rules." />

      <Section
        title="Society info"
        saveLabel="Save profile"
        saved={profileSaved}
        saving={profileMutation.isPending}
        onSave={() => profileMutation.mutate()}
      >
        {isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton height={48} />
            <Skeleton height={48} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {infoRows.map(({ key, label }) => (
                <TextField
                  key={key}
                  className={key === 'address' ? 'sm:col-span-2' : undefined}
                  label={label}
                  value={profile[key]}
                  onChangeText={(text) => setProfile((p) => ({ ...p, [key]: text }))}
                  keyboardType={key === 'pincode' ? 'number-pad' : 'default'}
                />
              ))}
            </div>
            <Checkbox
              label="Show in resident app directory"
              description="Residents can find this society when they sign up."
              value={profile.showInDirectory}
              onValueChange={(showInDirectory) => setProfile((p) => ({ ...p, showInDirectory }))}
            />
          </>
        )}
      </Section>

      <Section
        title="Contact details"
        description="How residents reach the society office."
        saveLabel="Save"
        saved={contactSaved}
        saving={contactMutation.isPending}
        onSave={() => contactMutation.mutate(contact)}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label="Contact email"
            keyboardType="email-address"
            autoComplete="email"
            value={contact.contactEmail}
            onChangeText={(contactEmail) => setContact((c) => ({ ...c, contactEmail }))}
            placeholder="admin@society.com"
          />
          <TextField
            label="Contact phone"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={contact.contactPhone}
            onChangeText={(contactPhone) => setContact((c) => ({ ...c, contactPhone }))}
            placeholder="+91 98765 43210"
          />
        </div>
      </Section>

      <Section
        title="Features"
        description="What residents see in the app."
        saveLabel="Save features"
        saved={featuresSaved}
        saving={featuresMutation.isPending}
        onSave={() => featuresMutation.mutate(features)}
      >
        <div className="flex flex-col divide-y divide-border">
          {FEATURE_FLAGS.map((feature) => (
            <SwitchRow
              key={feature.key}
              label={feature.label}
              value={features[feature.key]}
              onValueChange={(on) => setFeature(feature.key, on)}
            />
          ))}
        </div>
      </Section>

      <Section
        title="Billing config"
        description="Leave a field empty to clear it."
        saveLabel="Save billing config"
        saved={billingSaved}
        saving={billingMutation.isPending}
        onSave={() => billingMutation.mutate(billing)}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {BILLING_FIELDS.map(({ key, label }) => (
            <TextField
              key={key}
              label={label}
              keyboardType="number-pad"
              value={billing[key]}
              onChangeText={(text) => setBilling((b) => ({ ...b, [key]: text }))}
              placeholder="0"
            />
          ))}
        </div>
      </Section>

      <Section
        title="Complaint response times"
        description="Hours the office has to respond, per complaint category."
        saveLabel="Save response times"
        saved={slaSaved}
        saving={slaMutation.isPending}
        onSave={() => slaMutation.mutate(sla)}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SLA_FIELDS.map(({ key, label }) => (
            <TextField
              key={key}
              label={label}
              keyboardType="number-pad"
              value={sla[key]}
              onChangeText={(text) => setSla((s) => ({ ...s, [key]: text }))}
              placeholder="Hours"
            />
          ))}
        </div>
      </Section>

      <Card>
        <section className="flex flex-col gap-4" aria-label="Your account">
          <Heading level={2}>Your account</Heading>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { label: 'Name', value: user?.name },
              { label: 'Phone', value: user?.phone },
              { label: 'Role', value: user?.role?.replace('_', ' ') },
            ].map(({ label, value }) => (
              <div key={label} className="flex flex-col gap-1">
                <Text as="dt" variant="caption" tone="muted">
                  {label}
                </Text>
                <Text as="dd" variant="bodyStrong">
                  {value ?? '—'}
                </Text>
              </div>
            ))}
          </dl>
        </section>
      </Card>
    </div>
  );
}
