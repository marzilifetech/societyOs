'use client';

import { ArrowLeft, ArrowRight, Building2, Check, HeartPulse } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';

import {
  Banner,
  Button,
  Card,
  EmptyState,
  Heading,
  Spinner,
  Text,
  TextField,
  TextLink,
} from '@marzi/ui-web';

import { isVerifyOtpTotpChallenge, type VerifyOtpPayload } from '@societyos/api-client';

import { BackButton } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { filterSocieties, type SocietyOption } from '@/lib/care-login';
import { returnToResidentApp, useInResidentApp } from '@/lib/care-shell';
import { nationalNumber, spacedNumber } from '@/lib/phone-input';
import { useCareAuth } from '@/store/care-auth.store';

type Step = 'society' | 'phone' | 'otp';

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
    } catch (err) {
      // Private mode can refuse storage; there is then no session to clear.
      console.warn('[care] could not clear the stored session', err);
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

  const sendOtp = async () => {
    if (!society) return;
    setError('');
    setLoading(true);
    try {
      await careApi.post('/auth/send-otp', { phone: `+91${phone}`, societyId: society.id });
      setStep('otp');
      setResend(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We couldn’t send the code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: FormEvent) => {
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
        setError('This number needs two-factor sign-in, which isn’t available here.');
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
      setError(err instanceof Error ? err.message : 'Sign-in failed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const visible = filterSocieties(societies, societySearch);

  return (
    <div className="flex min-h-screen flex-col bg-primary text-primary-foreground">
      <div className={inApp ? 'px-6 pb-8 pt-4' : 'px-6 pb-8 pt-14'}>
        {inApp && (
          <div className="mb-4">
            <BackButton onClick={returnToResidentApp} label="Back to the app" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="mb-4 flex size-12 items-center justify-center rounded-card bg-primary-foreground/15 [&_svg]:size-6"
        >
          <HeartPulse />
        </div>
        <Heading level={1} className="text-title-1 text-primary-band-foreground">
          Marzi Care
        </Heading>
        <Text variant="body" className="mt-1 text-primary-foreground/80">
          Doctors, appointments, health and emergencies — for your community.
        </Text>
      </div>

      <div className="flex flex-1 flex-col gap-6 rounded-t-panel bg-background px-5 pb-10 pt-6 text-foreground">
        {sessionExpired && (
          <Banner tone="warning" title="Your session ended" body="Sign in again to carry on." />
        )}

        {step === 'society' && (
          <div className="flex flex-col gap-4">
            <StepHeader title="Find your society" subtitle="Choose the community you live in." />
            <TextField
              id="care-society-search"
              label="Search"
              placeholder="Society name or city"
              value={societySearch}
              onChangeText={setSocietySearch}
            />
            <SocietyResults
              loading={societiesLoading}
              total={societies.length}
              visible={visible}
              onPick={(s) => {
                setSociety(s);
                setStep('phone');
                setError('');
              }}
            />
          </div>
        )}

        {step === 'phone' && society && (
          <form
            noValidate
            className="flex flex-col gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              void sendOtp();
            }}
          >
            <StepBack
              onPress={() => {
                setStep('society');
                setError('');
              }}
            >
              {society.name}
            </StepBack>
            <StepHeader
              title="Enter your mobile number"
              subtitle="We’ll send a one-time code to check it’s you."
            />
            <TextField
              id="care-phone"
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
              {loading ? 'Sending the code…' : 'Send code'}
            </Button>
          </form>
        )}

        {step === 'otp' && society && (
          <form noValidate className="flex flex-col gap-6" onSubmit={verify}>
            <StepBack
              onPress={() => {
                setStep('phone');
                setOtp('');
                setError('');
              }}
            >
              Change number
            </StepBack>
            <StepHeader title="Enter the code" subtitle={`Sent to ${spacedNumber(phone)}.`} />
            <TextField
              id="care-otp"
              label="One-time code"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
              error={error || undefined}
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text variant="caption" tone="muted">
                Didn’t get it?
              </Text>
              {resend > 0 ? (
                <Text variant="caption" tone="muted">
                  You can ask again in {resend}s
                </Text>
              ) : (
                <TextLink onPress={() => void sendOtp()}>Send the code again</TextLink>
              )}
            </div>
            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={loading}
              disabled={otp.length < 4}
              icon={<Check />}
              iconPosition="trailing"
            >
              {loading ? 'Checking…' : 'Verify and continue'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

function SocietyResults({
  loading,
  total,
  visible,
  onPick,
}: {
  loading: boolean;
  total: number;
  visible: SocietyOption[];
  onPick: (s: SocietyOption) => void;
}) {
  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner label="Loading societies" />
      </div>
    );
  }
  if (total === 0) {
    return (
      <EmptyState
        title="No societies yet"
        body="The society list isn’t available right now. Try again in a moment."
      />
    );
  }
  if (visible.length === 0) {
    return (
      <EmptyState title="No matches" body="Check the spelling, or search by your city instead." />
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {visible.map((s) => (
        <li key={s.id}>
          <Card padding="sm" onPress={() => onPick(s)}>
            <span className="flex min-h-12 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-control bg-band text-primary-ink [&_svg]:size-5"
              >
                <Building2 />
              </span>
              <span className="flex min-w-0 flex-col">
                <Text as="span" variant="bodyStrong" className="break-words">
                  {s.name}
                </Text>
                {s.city && (
                  <Text as="span" variant="caption" tone="muted" className="break-words">
                    {s.city}
                  </Text>
                )}
              </span>
            </span>
          </Card>
        </li>
      ))}
    </ul>
  );
}

function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Heading level={2} className="text-title-2">
        {title}
      </Heading>
      <Text variant="body" tone="muted">
        {subtitle}
      </Text>
    </div>
  );
}

function StepBack({ onPress, children }: { onPress: () => void; children: string }) {
  return (
    <div>
      <Button tone="ghost" size="sm" icon={<ArrowLeft />} onPress={onPress} className="-ml-4">
        {children}
      </Button>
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
