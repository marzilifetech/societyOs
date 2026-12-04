'use client';

import { ArrowLeft, ArrowRight, HeartPulse, Search, Building2, Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import { isVerifyOtpTotpChallenge, type VerifyOtpPayload } from '@societyos/api-client';

import { BackButton } from '@/components/care/chrome';
import { Button, Field } from '@/components/primitives';
import { careApi } from '@/lib/care-api';
import { returnToResidentApp, useInResidentApp } from '@/lib/care-shell';
import { useCareAuth } from '@/store/care-auth.store';

type Step = 'society' | 'phone' | 'otp';
type SocietyOption = { id: string; name: string; city?: string };

const FALLBACK_SOCIETY_ID = process.env.NEXT_PUBLIC_SOCIETY_ID ?? '';

function CareLoginInner() {
  const router = useRouter();
  const inApp = useInResidentApp();
  const params = useSearchParams();
  const sessionExpired = params.get('reason') === 'session-expired';
  const setAuth = useCareAuth((s) => s.setAuth);

  const [step, setStep] = useState<Step>('society');
  const [societies, setSocieties] = useState<SocietyOption[]>([]);
  const [societiesLoading, setSocietiesLoading] = useState(true);
  const [societySearch, setSocietySearch] = useState('');
  const [society, setSociety] = useState<SocietyOption | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resend, setResend] = useState(0);

  // Clear any stale resident session on landing.
  useEffect(() => {
    try {
      localStorage.removeItem('care_token');
      localStorage.removeItem('care_refresh_token');
      localStorage.removeItem('care-auth');
    } catch {
      /* private mode — non-fatal */
    }
  }, []);

  // Load the public society directory for the picker.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await careApi.get<SocietyOption[]>('/societies');
        if (!alive) return;
        setSocieties(Array.isArray(list) ? list : []);
      } catch {
        // Directory unavailable — fall back to a single configured society.
        if (alive && FALLBACK_SOCIETY_ID) {
          setSocieties([{ id: FALLBACK_SOCIETY_ID, name: 'My society' }]);
        }
      } finally {
        if (alive) setSocietiesLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (step !== 'otp' || resend <= 0) return;
    const t = setTimeout(() => setResend((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, resend]);

  const filteredSocieties = societies.filter((s) =>
    `${s.name} ${s.city ?? ''}`.toLowerCase().includes(societySearch.trim().toLowerCase()),
  );

  const sendOtp = async () => {
    if (!society) return;
    setError('');
    setLoading(true);
    try {
      await careApi.post('/auth/send-otp', { phone: `+91${phone}`, societyId: society.id });
      setStep('otp');
      setResend(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!society) return;
    setError('');
    setLoading(true);
    try {
      const res = await careApi.post<VerifyOtpPayload>('/auth/verify-otp', {
        phone: `+91${phone}`,
        otp,
        societyId: society.id,
      });
      if (isVerifyOtpTotpChallenge(res)) {
        setError('This number needs 2-factor sign-in, which isn’t available here.');
        return;
      }
      setAuth(res.accessToken, res.refreshToken, {
        id: res.user.id,
        name: res.user.name ?? '',
        phone: res.user.phone,
        role: res.user.role,
        status: res.user.status,
        societyId: res.user.societyId ?? society.id,
        societyName: society.name,
      });
      router.replace('/care');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-primary-700 to-primary-800 text-white">
      <div className={inApp ? 'px-6 pb-8 pt-4' : 'px-6 pb-8 pt-14'}>
        {inApp && (
          <div className="mb-4">
            <BackButton onClick={returnToResidentApp} label="Back to the app" />
          </div>
        )}
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
          <HeartPulse className="h-6 w-6" />
        </div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight">Marzi Care</h1>
        <p className="mt-1 text-[14px] text-white/75">
          Doctors, appointments, health & emergencies — for your community.
        </p>
      </div>

      <div className="flex-1 rounded-t-3xl bg-gray-50 px-5 pb-10 pt-6 text-gray-900">
        {sessionExpired && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[13px] text-amber-900">Your session ended. Please sign in again.</p>
          </div>
        )}

        {step === 'society' && (
          <div>
            <h2 className="text-[20px] font-semibold tracking-tight">Find your society</h2>
            <p className="mb-4 mt-1 text-[13px] text-gray-500">Select the community you live in.</p>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={societySearch}
                onChange={(e) => setSocietySearch(e.target.value)}
                placeholder="Search by name or city"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
              />
            </div>
            {societiesLoading ? (
              <p className="py-8 text-center text-[13px] text-gray-500">Loading societies…</p>
            ) : filteredSocieties.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-gray-500">
                No societies available yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {filteredSocieties.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => {
                        setSociety(s);
                        setStep('phone');
                        setError('');
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left transition-colors hover:border-primary-300 active:bg-gray-50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-gray-950">{s.name}</p>
                        {s.city && <p className="truncate text-[12px] text-gray-500">{s.city}</p>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {step === 'phone' && society && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendOtp();
            }}
          >
            <button
              type="button"
              onClick={() => {
                setStep('society');
                setError('');
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-gray-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {society.name}
            </button>
            <h2 className="text-[20px] font-semibold tracking-tight">Enter your mobile number</h2>
            <p className="mb-4 mt-1 text-[13px] text-gray-500">
              We’ll send a one-time code to verify it’s you.
            </p>
            <Field label="Mobile number" required error={error || undefined}>
              <div className="flex h-12 overflow-hidden rounded-xl border border-gray-200 bg-white focus-within:border-primary-500 focus-within:ring-4 focus-within:ring-primary-100">
                <span className="flex items-center border-r border-gray-200 bg-gray-50 px-3 text-[14px] font-medium text-gray-500">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="10-digit number"
                  className="flex-1 px-3 text-[15px] text-gray-900 outline-none"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  autoFocus
                />
              </div>
            </Field>
            <Button
              type="submit"
              fullWidth
              loading={loading}
              disabled={phone.length !== 10}
              trailingIcon={!loading ? <ArrowRight className="h-4 w-4" /> : undefined}
              className="mt-5 h-12 rounded-xl"
            >
              {loading ? 'Sending…' : 'Send code'}
            </Button>
          </form>
        )}

        {step === 'otp' && society && (
          <form onSubmit={verify}>
            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setOtp('');
                setError('');
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-gray-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Change number
            </button>
            <h2 className="text-[20px] font-semibold tracking-tight">Enter the code</h2>
            <p className="mb-4 mt-1 text-[13px] text-gray-500">
              Sent to +91 {phone.slice(0, 5)} {phone.slice(5)}.
            </p>
            <Field label="One-time code" required error={error || undefined}>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••"
                maxLength={6}
                className="h-14 w-full rounded-xl border border-gray-200 bg-white text-center text-[26px] font-semibold tracking-[0.4em] outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
            </Field>
            <div className="mt-2 flex items-center justify-between text-[12px]">
              <span className="text-gray-500">Didn’t get it?</span>
              {resend > 0 ? (
                <span className="text-gray-400">Resend in {resend}s</span>
              ) : (
                <button
                  type="button"
                  onClick={sendOtp}
                  disabled={loading}
                  className="font-medium text-primary-700 disabled:opacity-40"
                >
                  Resend code
                </button>
              )}
            </div>
            <Button
              type="submit"
              fullWidth
              loading={loading}
              disabled={otp.length < 4}
              trailingIcon={!loading ? <Check className="h-4 w-4" /> : undefined}
              className="mt-5 h-12 rounded-xl"
            >
              {loading ? 'Verifying…' : 'Verify & continue'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function CareLoginPage() {
  return (
    <Suspense fallback={null}>
      <CareLoginInner />
    </Suspense>
  );
}
