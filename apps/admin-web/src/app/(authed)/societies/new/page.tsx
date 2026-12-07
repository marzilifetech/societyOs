'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Check, CheckCircle2, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';

import {
  Banner,
  Button,
  Card,
  Heading,
  PageHeader,
  SwitchRow,
  Text,
  TextField,
  TextLink,
  cn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { importOutcome, type ImportResult } from '@/lib/csv';
import { plural } from '@/lib/display';
import {
  EMPTY_SOCIETY,
  createSocietyPayload,
  csvRowCount,
  firstAdminErrors,
  societyErrors,
  type FirstAdminForm,
  type SocietyForm,
} from '@/lib/societies';
import { useAuthStore } from '@/store/auth.store';

const STEPS = ['Society', 'First admin', 'Flats', 'Residents', 'Check and create'] as const;

/** Shaped by AdminService.createSociety. */
type Created = {
  society: { id: string; name: string };
  admin: { name: string; phone: string };
  flats: ImportResult;
  residents: ImportResult;
};

type CsvFile = { name: string; text: string };

const BACK = (
  <TextLink asChild>
    <Link href="/societies">
      <ArrowLeft aria-hidden="true" className="size-5" />
      Societies
    </Link>
  </TextLink>
);

function Stepper({ step }: { step: number }) {
  return (
    <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Steps">
      {STEPS.map((label, i) => {
        const done = i < step;
        const current = i === step;
        return (
          <li
            key={label}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex min-h-10 items-center gap-2 rounded-pill px-4 text-sm font-semibold',
              current && 'bg-primary text-primary-foreground',
              done && 'bg-muted text-foreground',
              !current && !done && 'border border-border text-muted-foreground',
            )}
          >
            {done ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <span aria-hidden="true">{i + 1}</span>
            )}
            {label}
            {done ? <span className="sr-only">(done)</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function CsvPicker({
  columns,
  file,
  onChange,
  noun,
}: {
  columns: string;
  file: CsvFile | null;
  onChange: (file: CsvFile | null) => void;
  noun: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    // Cleared, so choosing the same file again after Remove still fires.
    if (ref.current) ref.current.value = '';
    if (!chosen) return;
    try {
      onChange({ name: chosen.name, text: await chosen.text() });
    } catch (err) {
      toast.error((err as Error).message || 'Could not read that file.');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Text tone="muted">
        Optional — you can add these later from the society’s console. The file’s first row names
        the columns: <code className="font-mono text-foreground">{columns}</code>
      </Text>
      <input
        ref={ref}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void pick(e)}
      />
      {file ? (
        <div className="flex flex-wrap items-center gap-3">
          <Text variant="bodyStrong">
            {file.name} · {plural(csvRowCount(file.text), noun)}
          </Text>
          <Button size="sm" tone="ghost" onPress={() => onChange(null)}>
            Remove
          </Button>
        </div>
      ) : (
        <div>
          <Button
            tone="outline"
            icon={<UploadCloud aria-hidden="true" />}
            onPress={() => ref.current?.click()}
          >
            Choose a CSV file
          </Button>
        </div>
      )}
    </div>
  );
}

function Review({
  society,
  admin,
  flats,
  residents,
}: {
  society: SocietyForm;
  admin: FirstAdminForm;
  flats: CsvFile | null;
  residents: CsvFile | null;
}) {
  const rows: [string, string][] = [
    ['Society', society.name.trim()],
    ['Join code', society.shortCode.trim().toUpperCase() || 'None'],
    ['Address', `${society.address.trim()}, ${society.city.trim()} ${society.pincode.trim()}`],
    [
      'Contact',
      [society.contactPhone.trim(), society.contactEmail.trim()].filter(Boolean).join(' · ') ||
        'None',
    ],
    ['App directory', society.showInDirectory ? 'Listed' : 'Not listed'],
    [
      'First admin',
      [admin.name.trim(), admin.phone.trim(), admin.email.trim()].filter(Boolean).join(' · '),
    ],
    ['Flats', flats ? `${plural(csvRowCount(flats.text), 'flat')} from ${flats.name}` : 'None'],
    [
      'Residents',
      residents
        ? `${plural(csvRowCount(residents.text), 'resident')} from ${residents.name}`
        : 'None',
    ],
  ];
  return (
    <dl className="m-0 divide-y divide-border">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:gap-4">
          <Text as="dt" variant="label" tone="muted" className="sm:w-36 sm:shrink-0">
            {label}
          </Text>
          <Text as="dd" className="break-words">
            {value}
          </Text>
        </div>
      ))}
    </dl>
  );
}

function Done({
  created,
  imported,
}: {
  created: Created;
  imported: { flats: boolean; residents: boolean };
}) {
  const router = useRouter();
  const problems = [
    ...(created.flats?.errors ?? []).map((e) => `Flats file, row ${e.row}: ${e.reason}`),
    ...(created.residents?.errors ?? []).map((e) => `Residents file, row ${e.row}: ${e.reason}`),
  ];
  return (
    <div className="flex max-w-2xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <Card padding="md" className="flex flex-col items-start gap-4">
        <CheckCircle2 aria-hidden="true" className="size-12 text-tone-success-ink" />
        <div className="flex flex-col gap-1">
          <Heading level={1}>{created.society.name} is ready</Heading>
          <Text tone="muted">
            {created.admin.name} can sign in now with {created.admin.phone}.
          </Text>
        </div>
        {imported.flats ? <Text>{importOutcome(created.flats, 'flat')}</Text> : null}
        {imported.residents ? <Text>{importOutcome(created.residents, 'resident')}</Text> : null}
        {problems.length ? (
          <div className="flex w-full flex-col gap-2">
            <Banner
              tone="warning"
              title={`${plural(problems.length, 'row')} could not be added. Fix them and import again from the society’s console.`}
            />
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
              {problems.slice(0, 8).map((p) => (
                <li key={p}>
                  <Text variant="caption">{p}</Text>
                </li>
              ))}
            </ul>
            {problems.length > 8 ? (
              <Text variant="caption" tone="muted">
                …and {problems.length - 8} more.
              </Text>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button onPress={() => router.push(`/societies/${created.society.id}`)}>
            Open the society
          </Button>
          <Button tone="ghost" onPress={() => router.push('/societies')}>
            All societies
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function NewSocietyPage() {
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [society, setSociety] = useState<SocietyForm>(EMPTY_SOCIETY);
  const [admin, setAdmin] = useState<FirstAdminForm>({ name: '', phone: '', email: '' });
  const [flats, setFlats] = useState<CsvFile | null>(null);
  const [residents, setResidents] = useState<CsvFile | null>(null);

  const sErrors = societyErrors(society);
  const aErrors = firstAdminErrors(admin);
  const stepErrors = [sErrors, aErrors];
  const shownS = (k: keyof SocietyForm) => (tried ? sErrors[k] : undefined);
  const shownA = (k: keyof FirstAdminForm) => (tried ? aErrors[k] : undefined);
  const setS = (k: keyof SocietyForm) => (value: string) =>
    setSociety((f) => ({ ...f, [k]: value }));
  const setA = (k: keyof FirstAdminForm) => (value: string) =>
    setAdmin((f) => ({ ...f, [k]: value }));

  const create = useMutation({
    mutationFn: () =>
      api.post<Created>(
        '/admin/societies',
        createSocietyPayload(society, admin, {
          flats: flats?.text ?? '',
          residents: residents?.text ?? '',
        }),
      ),
    onSuccess: (data) => toast.success(`${data.society.name} is onboarded.`),
    onError: (err: Error) => toast.error(err.message || 'Not created. Please try again.'),
  });

  const next = () => {
    const errors = stepErrors[step];
    if (errors && Object.keys(errors).length) {
      setTried(true);
      return;
    }
    setTried(false);
    setStep((s) => s + 1);
  };

  const submit = () => {
    // Both required steps, again: either could have been left by Back.
    const bad = stepErrors.findIndex((e) => Object.keys(e).length > 0);
    if (bad >= 0) {
      setTried(true);
      setStep(bad);
      return;
    }
    create.mutate();
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
        <PageHeader title="Onboard a society" back={BACK} />
        <Banner tone="info" title="Only a platform super admin can onboard a society." />
      </div>
    );
  }

  if (create.data) {
    return (
      <Done
        created={create.data}
        imported={{ flats: Boolean(flats), residents: Boolean(residents) }}
      />
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Onboard a society"
        description="Create the society and its first admin. Flats and residents can come from a file now, or later."
        back={BACK}
      />
      <Stepper step={step} />

      <Card padding="md" className="flex flex-col gap-4">
        <Heading level={2}>{STEPS[step]}</Heading>

        {step === 0 ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <TextField
                className="md:col-span-2"
                label="Society name"
                value={society.name}
                onChangeText={setS('name')}
                placeholder="Prestige Lakeside Habitat"
                maxLength={120}
                error={shownS('name')}
              />
              <TextField
                className="md:col-span-2"
                label="Address"
                value={society.address}
                onChangeText={setS('address')}
                placeholder="Street, area, landmark"
                multiline
                rows={2}
                maxLength={500}
                error={shownS('address')}
              />
              <TextField
                label="City"
                value={society.city}
                onChangeText={setS('city')}
                placeholder="Bengaluru"
                maxLength={80}
                error={shownS('city')}
              />
              <TextField
                label="Pincode"
                value={society.pincode}
                onChangeText={setS('pincode')}
                placeholder="560103"
                keyboardType="number-pad"
                maxLength={8}
                error={shownS('pincode')}
              />
              <TextField
                label="Join code (optional)"
                hint="Residents can type it to find the society. Must be unique."
                value={society.shortCode}
                onChangeText={setS('shortCode')}
                placeholder="MZ-PLH1"
                maxLength={20}
                error={shownS('shortCode')}
              />
              <TextField
                label="Contact phone (optional)"
                hint="Shown to residents."
                value={society.contactPhone}
                onChangeText={setS('contactPhone')}
                placeholder="080 2345 6789"
                keyboardType="phone-pad"
                maxLength={20}
                error={shownS('contactPhone')}
              />
              <TextField
                className="md:col-span-2"
                label="Contact email (optional)"
                hint="Shown to residents."
                value={society.contactEmail}
                onChangeText={setS('contactEmail')}
                placeholder="office@society.in"
                keyboardType="email-address"
                error={shownS('contactEmail')}
              />
            </div>
            <SwitchRow
              label="List in the app’s society directory"
              description="People choosing their society before signing in can find it."
              value={society.showInDirectory}
              onValueChange={(showInDirectory) => setSociety((f) => ({ ...f, showInDirectory }))}
            />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text tone="muted">
              They get an admin account in the new society and can sign in straight away with this
              mobile number.
            </Text>
            <div className="grid gap-4 md:grid-cols-2">
              <TextField
                className="md:col-span-2"
                label="Full name"
                value={admin.name}
                onChangeText={setA('name')}
                maxLength={120}
                error={shownA('name')}
              />
              <TextField
                label="Mobile number"
                value={admin.phone}
                onChangeText={setA('phone')}
                placeholder="98765 43210"
                keyboardType="phone-pad"
                maxLength={16}
                error={shownA('phone')}
              />
              <TextField
                label="Email (optional)"
                value={admin.email}
                onChangeText={setA('email')}
                placeholder="admin@society.in"
                keyboardType="email-address"
                error={shownA('email')}
              />
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <CsvPicker
            columns="block,floor,number,areaSqft"
            file={flats}
            onChange={setFlats}
            noun="flat"
          />
        ) : null}

        {step === 3 ? (
          <CsvPicker
            columns="name,phone,email,block,flatNumber,type"
            file={residents}
            onChange={setResidents}
            noun="resident"
          />
        ) : null}

        {step === 4 ? (
          <Review society={society} admin={admin} flats={flats} residents={residents} />
        ) : null}
      </Card>

      <div className="flex flex-wrap justify-between gap-3">
        <Button
          tone="ghost"
          disabled={step === 0 || create.isPending}
          onPress={() => {
            setTried(false);
            setStep((s) => s - 1);
          }}
        >
          Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onPress={next}>Next</Button>
        ) : (
          <Button loading={create.isPending} onPress={submit}>
            Create society
          </Button>
        )}
      </div>
    </div>
  );
}
