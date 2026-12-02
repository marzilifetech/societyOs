'use client';

import { ArrowLeft, ArrowRight, Building2, ShieldCheck, Headphones, Layers } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import {
  unwrapApiEnvelope,
  isVerifyOtpTotpChallenge,
  type AdminVerifyOtpPayload,
} from '@societyos/api-client';

import { Button, Field, Input } from '@/components/primitives';
import { api } from '@/lib/api';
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

const STEP_ORDER: Step[] = ['phone', 'otp', '2fa'];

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

  const handleSendOtp = async (e: React.FormEvent) => {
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

  const handleVerify = async (e: React.FormEvent) => {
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

  const handle2fa = async (e: React.FormEvent) => {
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

  const stepIndex = STEP_ORDER.indexOf(step);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Brand panel — hidden on small screens. Solid magenta with a subtle
          diagonal pattern overlay; intentionally low-key so the form is the
          centre of attention. */}
      <aside className="relative hidden w-[42%] overflow-hidden bg-primary-700 text-white lg:flex xl:w-[44%]">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="relative flex w-full flex-col justify-between p-12 xl:p-16">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 backdrop-blur-sm">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-[15px] font-semibold tracking-tight">SocietyOS</span>
          </div>

          <div className="max-w-md">
            <h1 className="text-[42px] font-semibold leading-[1.05] tracking-tight xl:text-[48px]">
              The control room for your community.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-white/75">
              Operate every society you manage from one calm dashboard — residents, staff, billing,
              and emergencies, all in one place.
            </p>
          </div>

          <ul className="max-w-md space-y-5">
            {VALUE_PROPS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 backdrop-blur-sm">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[14px] font-medium">{title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-white/70">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[400px]">
          {/* Compact mobile-only brand mark */}
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-700 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-[14px] font-semibold tracking-tight text-gray-950">
              SocietyOS
            </span>
          </div>

          {sessionExpired && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-[13px] leading-snug text-amber-900">
                Your session ended automatically. Sign in again to continue.
              </p>
            </div>
          )}

          {/* Step indicator — three dots, current is filled */}
          <div className="mb-6 flex items-center gap-2" aria-label={`Step ${stepIndex + 1} of 3`}>
            {STEP_ORDER.map((s, i) => (
              <span
                key={s}
                className={`h-1 rounded-full transition-all ${
                  i === stepIndex
                    ? 'w-8 bg-primary-700'
                    : i < stepIndex
                      ? 'w-8 bg-primary-200'
                      : 'w-4 bg-gray-200'
                }`}
              />
            ))}
            <span className="ml-auto text-[12px] font-medium text-gray-500">
              {stepIndex + 1} of 3
            </span>
          </div>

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

          <p className="mt-8 text-center text-[12px] text-gray-500">
            Trouble signing in? Reach the platform team at{' '}
            <a className="text-gray-700 underline" href="mailto:platform@marzitech.in">
              platform@marzitech.in
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Step components — kept inline rather than separate files because the login
// page is the only consumer and the steps share visual identity.
// ──────────────────────────────────────────────────────────────────────────────

function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-[24px] font-semibold leading-tight tracking-tight text-gray-950">
        {title}
      </h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-gray-500">{subtitle}</p>
    </div>
  );
}

function PhoneStep({
  phone,
  setPhone,
  loading,
  error,
  onSubmit,
}: {
  phone: string;
  setPhone: (v: string) => void;
  loading: boolean;
  error: string;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <StepHeader
        title="Sign in"
        subtitle="Enter your registered mobile number. We'll send you a one-time code."
      />

      <Field label="Mobile number" required error={error || undefined}>
        <div className="flex h-9 overflow-hidden rounded-lg border border-gray-300 bg-white transition-colors focus-within:border-gray-900 focus-within:ring-4 focus-within:ring-gray-200">
          <span className="flex items-center border-r border-gray-300 bg-gray-50 px-3 text-[13px] font-medium text-gray-500">
            +91
          </span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="10-digit number"
            className="flex-1 px-3 text-sm text-gray-900 outline-none placeholder:text-gray-400"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            autoFocus
          />
        </div>
      </Field>

      <Button
        type="submit"
        fullWidth
        size="md"
        loading={loading}
        disabled={phone.length !== 10}
        trailingIcon={!loading ? <ArrowRight className="h-4 w-4" /> : undefined}
      >
        {loading ? 'Sending OTP…' : 'Continue'}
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
}: {
  phone: string;
  otp: string;
  setOtp: (v: string) => void;
  loading: boolean;
  error: string;
  resendCountdown: number;
  onSubmit: (e: React.FormEvent) => void;
  onResend: () => void;
  onBack: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="mb-1 inline-flex items-center gap-1.5 text-[13px] text-gray-500 transition-colors hover:text-gray-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Change number
      </button>

      <StepHeader
        title="Enter the code"
        subtitle={`A 4-digit OTP was sent to +91 ${phone.slice(0, 5)} ${phone.slice(5)}.`}
      />

      <Field label="One-time code" required error={error || undefined}>
        <div className="relative">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••"
            maxLength={4}
            className="h-14 w-full rounded-lg border border-gray-300 bg-white text-center text-[28px] font-semibold tracking-[0.4em] text-gray-900 outline-none transition-colors placeholder:text-gray-300 focus:border-gray-900 focus:ring-4 focus:ring-gray-200"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
            autoFocus
          />
        </div>
      </Field>

      <div className="flex items-center justify-between text-[12px]">
        <span className="text-gray-500">Didn&apos;t receive it?</span>
        {resendCountdown > 0 ? (
          <span className="text-gray-400">Resend in {resendCountdown}s</span>
        ) : (
          <button
            type="button"
            onClick={onResend}
            disabled={loading}
            className="font-medium text-gray-900 hover:underline disabled:opacity-40"
          >
            Resend OTP
          </button>
        )}
      </div>

      <Button
        type="submit"
        fullWidth
        size="md"
        loading={loading}
        disabled={otp.length !== 4}
        trailingIcon={!loading ? <ArrowRight className="h-4 w-4" /> : undefined}
      >
        {loading ? 'Verifying…' : 'Verify & sign in'}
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
}: {
  code: string;
  setCode: (v: string) => void;
  loading: boolean;
  error: string;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="mb-1 inline-flex items-center gap-1.5 text-[13px] text-gray-500 transition-colors hover:text-gray-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>

      <StepHeader
        title="Two-factor code"
        subtitle="Enter the 6-digit code from your authenticator app."
      />

      <Field label="Authenticator code" required error={error || undefined}>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="••••••"
          maxLength={6}
          className="h-14 w-full rounded-lg border border-gray-300 bg-white text-center text-[28px] font-semibold tracking-[0.4em] text-gray-900 outline-none transition-colors placeholder:text-gray-300 focus:border-gray-900 focus:ring-4 focus:ring-gray-200"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          autoFocus
        />
      </Field>

      <Button
        type="submit"
        fullWidth
        size="md"
        loading={loading}
        disabled={code.length !== 6}
        trailingIcon={!loading ? <ShieldCheck className="h-4 w-4" /> : undefined}
      >
        {loading ? 'Verifying…' : 'Verify & sign in'}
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
