'use client';

import { ArrowLeft, ArrowRight, Building2, Headphones, Layers, ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';

import { Banner, Button, Heading, Text, TextField, TextLink } from '@marzi/ui-web';

import {
  unwrapApiEnvelope,
  isVerifyOtpTotpChallenge,
  type AdminVerifyOtpPayload,
} from '@societyos/api-client';

import { api } from '@/lib/api';
import { nationalNumber, spacedNumber } from '@/lib/phone-input';
import { useAuthStore } from '@/store/auth.store';

type Step = 'phone' | 'otp' | '2fa';

const SOCIETY_ID = process.env.NEXT_PUBLIC_SOCIETY_ID ?? '';

/**
 * Roles allowed into the admin console.
 *
 * BUILDING_ADMIN belongs here and was missing: granting an admin any block
 * scope sets User.role to BUILDING_ADMIN (see AdminAccessService.upsertAdmin),
 * so every block-scoped admin verified their OTP successfully and was then
 * thrown straight back out with "Access denied" — a real admin, told the
 * console was not for them, with no way to self-diagnose.
 */
const CONSOLE_ROLES = new Set(['ADMIN', 'BUILDING_ADMIN', 'SUPER_ADMIN']);

type PendingAdminTotp = {
  phoneE164: string;
  otp: string;
  societyId: string;
};

const VALUE_PROPS: Array<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}> = [
  {
    icon: Building2,
    title: 'Multi-society admin',
    body: 'Switch between communities, suspend, archive — all from one console.',
  },
  {
    icon: ShieldCheck,
    title: 'Compliance built-in',
    body: 'DPDP-ready audit trail, OTP via Marzi, role-scoped access.',
  },
  {
    icon: Headphones,
    title: 'Resident care, faster',
    body: 'Real-time SOS, complaints, and service requests in one queue.',
  },
];

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionExpired = searchParams.get('reason') === 'session-expired';
  const setAuth = useAuthStore((s) => s.setAuth);

  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [totpPending, setTotpPending] = useState<PendingAdminTotp | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);

  // Resend cooldown — 30s after OTP request, decrements once per second.
  useEffect(() => {
    if (step !== 'otp' || resendCountdown <= 0) return;
    const t = setTimeout(() => setResendCountdown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, resendCountdown]);

  // Wipe any stale auth artefacts when the user lands on /login. Belt-and-
  // braces with the api-client's auth-route filter: even if some legacy
  // code path leaks credentials, this ensures a fresh-start state.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_refresh_token');
      localStorage.removeItem('admin_selected_society_id');
      localStorage.removeItem('admin-auth');
      sessionStorage.removeItem('admin_reauth_token');
    } catch {
      /* private mode or quota — non-fatal */
    }
  }, []);

  // Each step's field takes focus when the step appears: the button that led
  // here has gone, and focus must not fall back to the top of the page.
  useEffect(() => {
    document.getElementById(`login-${step}`)?.focus();
  }, [step]);

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!SOCIETY_ID) {
      setError('NEXT_PUBLIC_SOCIETY_ID is not set. Check the admin-web .env.local.');
      return;
    }
    setLoading(true);
    try {
      await api.post<object>('/auth/send-otp', { phone: `+91${phone}`, societyId: SOCIETY_ID });
      setStep('otp');
      setResendCountdown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCountdown > 0 || loading) return;
    setError('');
    setLoading(true);
    try {
      await api.post<object>('/auth/send-otp', { phone: `+91${phone}`, societyId: SOCIETY_ID });
      setResendCountdown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!SOCIETY_ID) {
      setError('NEXT_PUBLIC_SOCIETY_ID is not set.');
      return;
    }
    setLoading(true);
    try {
      const raw = await api.post<object>('/auth/verify-otp', {
        phone: `+91${phone}`,
        otp,
        societyId: SOCIETY_ID,
        client: 'admin',
      });
      const res = unwrapApiEnvelope<AdminVerifyOtpPayload>(raw);

      if (isVerifyOtpTotpChallenge(res)) {
        setTotpPending({ phoneE164: `+91${phone}`, otp, societyId: SOCIETY_ID });
        setStep('2fa');
        return;
      }

      if (!CONSOLE_ROLES.has(res.user.role)) {
        throw new Error('Access denied — this console is for society admins only.');
      }

      setAuth(res.accessToken, res.refreshToken, {
        id: res.user.id,
        name: res.user.name ?? '',
        phone: res.user.phone,
        role: res.user.role,
        societyId: res.user.societyId ?? SOCIETY_ID,
      });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handle2fa = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (!totpPending) throw new Error('Session expired. Sign in again.');
      const raw = await api.post<object>('/auth/verify-otp', {
        phone: totpPending.phoneE164,
        otp: totpPending.otp,
        societyId: totpPending.societyId,
        client: 'admin',
        totpCode: twoFactorCode,
      });
      const res = unwrapApiEnvelope<AdminVerifyOtpPayload>(raw);

      if (isVerifyOtpTotpChallenge(res)) {
        setError('Invalid authenticator code. Try again.');
        return;
      }
      if (!CONSOLE_ROLES.has(res.user.role)) {
        throw new Error('Access denied — this console is for society admins only.');
      }
      setAuth(res.accessToken, res.refreshToken, {
        id: res.user.id,
        name: res.user.name ?? '',
        phone: res.user.phone,
        role: res.user.role,
        societyId: res.user.societyId ?? totpPending.societyId,
      });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* The brand on a maroon band, as on the website. Wide screens only; the
          form is the point of the page. */}
      <aside className="hidden w-[42%] flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex xl:w-[44%] xl:p-16">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-10 items-center justify-center rounded-control bg-primary-foreground/10 [&_svg]:size-5"
          >
            <Layers />
          </div>
          <Text as="span" variant="headline">
            SocietyOS
          </Text>
        </div>

        <div className="max-w-md">
          <Heading level={1} className="text-display text-primary-band-foreground">
            The control room for your community.
          </Heading>
          <Text variant="body" className="mt-5 text-primary-foreground/80">
            Operate every society you manage from one calm dashboard — residents, staff, billing,
            and emergencies, all in one place.
          </Text>
        </div>

        <ul className="flex max-w-md flex-col gap-5">
          {VALUE_PROPS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-4">
              <div
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-foreground/10 [&_svg]:size-5"
              >
                <Icon />
              </div>
              <div>
                <Text variant="bodyStrong">{title}</Text>
                <Text variant="caption" className="mt-0.5 text-primary-foreground/80">
                  {body}
                </Text>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="flex w-full max-w-md flex-col gap-6">
          {/* The brand, on a narrow screen where the band is hidden. */}
          <div className="flex items-center gap-2 lg:hidden">
            <div
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-control bg-primary text-primary-foreground [&_svg]:size-5"
            >
              <Layers />
            </div>
            <Text as="span" variant="headline">
              SocietyOS
            </Text>
          </div>

          {sessionExpired && (
            <Banner
              tone="info"
              title="Your session ended"
              body="You were signed out automatically. Sign in again to carry on."
            />
          )}

          {step === 'phone' && (
            <PhoneStep
              phone={phone}
              setPhone={setPhone}
              loading={loading}
              error={error}
              onSubmit={handleSendOtp}
            />
          )}

          {step === 'otp' && (
            <OtpStep
              phone={phone}
              otp={otp}
              setOtp={setOtp}
              loading={loading}
              error={error}
              resendCountdown={resendCountdown}
              onSubmit={handleVerify}
              onResend={handleResend}
              onBack={() => {
                setStep('phone');
                setOtp('');
                setError('');
              }}
            />
          )}

          {step === '2fa' && (
            <TotpStep
              code={twoFactorCode}
              setCode={setTwoFactorCode}
              loading={loading}
              error={error}
              onSubmit={handle2fa}
              onBack={() => {
                setStep('otp');
                setTwoFactorCode('');
                setTotpPending(null);
                setError('');
              }}
            />
          )}

          <Text variant="caption" tone="muted" className="text-center">
            Trouble signing in? Write to the platform team at{' '}
            <TextLink href="mailto:platform@marzitech.in">platform@marzitech.in</TextLink>
          </Text>
        </div>
      </main>
    </div>
  );
}

// The steps share one look and have one consumer, so they live here.

function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Heading level={2} className="text-title-1">
        {title}
      </Heading>
      <Text variant="body" tone="muted">
        {subtitle}
      </Text>
    </div>
  );
}

function BackButton({ onPress, children }: { onPress: () => void; children: string }) {
  return (
    <div>
      <Button tone="ghost" size="sm" icon={<ArrowLeft />} onPress={onPress} className="-ml-4">
        {children}
      </Button>
    </div>
  );
}

type StepProps = {
  loading: boolean;
  error: string;
  onSubmit: (e: FormEvent) => void;
};

function PhoneStep({
  phone,
  setPhone,
  loading,
  error,
  onSubmit,
}: StepProps & { phone: string; setPhone: (v: string) => void }) {
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <StepHeader
        title="Sign in"
        subtitle="Enter your registered mobile number. We’ll send you a one-time code."
      />
      <TextField
        id="login-phone"
        label="Mobile number"
        prefix="+91"
        keyboardType="phone-pad"
        autoComplete="tel-national"
        placeholder="10-digit number"
        value={phone}
        onChangeText={(v) => setPhone(nationalNumber(v))}
        error={error || undefined}
        required
      />
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={loading}
        disabled={phone.length !== 10}
        icon={<ArrowRight />}
        iconPosition="trailing"
      >
        {loading ? 'Sending the code…' : 'Continue'}
      </Button>
    </form>
  );
}

function OtpStep({
  phone,
  otp,
  setOtp,
  loading,
  error,
  resendCountdown,
  onSubmit,
  onResend,
  onBack,
}: StepProps & {
  phone: string;
  otp: string;
  setOtp: (v: string) => void;
  resendCountdown: number;
  onResend: () => void;
  onBack: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <BackButton onPress={onBack}>Change number</BackButton>
      <StepHeader
        title="Enter the code"
        subtitle={`We sent a 4-digit code to ${spacedNumber(phone)}.`}
      />
      <TextField
        id="login-otp"
        label="One-time code"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        maxLength={4}
        value={otp}
        onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 4))}
        error={error || undefined}
        required
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="caption" tone="muted">
          Didn’t get it?
        </Text>
        {resendCountdown > 0 ? (
          <Text variant="caption" tone="muted" testID="resend-countdown">
            You can ask again in {resendCountdown}s
          </Text>
        ) : (
          <TextLink onPress={onResend}>Send the code again</TextLink>
        )}
      </div>
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={loading}
        disabled={otp.length !== 4}
        icon={<ArrowRight />}
        iconPosition="trailing"
      >
        {loading ? 'Checking…' : 'Verify and sign in'}
      </Button>
    </form>
  );
}

function TotpStep({
  code,
  setCode,
  loading,
  error,
  onSubmit,
  onBack,
}: StepProps & { code: string; setCode: (v: string) => void; onBack: () => void }) {
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <BackButton onPress={onBack}>Back</BackButton>
      <StepHeader
        title="Two-factor code"
        subtitle="Enter the 6-digit code from your authenticator app."
      />
      <TextField
        id="login-2fa"
        label="Authenticator code"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        error={error || undefined}
        required
      />
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={loading}
        disabled={code.length !== 6}
        icon={<ShieldCheck />}
        iconPosition="trailing"
      >
        {loading ? 'Checking…' : 'Verify and sign in'}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  );
}
