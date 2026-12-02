'use client';

import { Stethoscope, HeartPulse, CalendarDays, Pill, FileText, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { BottomNav, CareBody } from '@/components/care/chrome';
import { useCareAuth } from '@/store/care-auth.store';

const QUICK = [
  {
    href: '/care/medical',
    title: 'Medical',
    desc: 'Doctors & appointments',
    icon: Stethoscope,
    tint: 'bg-primary-50 text-primary-700',
  },
  {
    href: '/care/health',
    title: 'Health',
    desc: 'Vitals, meds & records',
    icon: HeartPulse,
    tint: 'bg-teal-50 text-teal-700',
  },
  {
    href: '/care/medical/appointments',
    title: 'My appointments',
    desc: 'Upcoming & past visits',
    icon: CalendarDays,
    tint: 'bg-indigo-50 text-indigo-700',
  },
  {
    href: '/care/health/medications',
    title: 'Medications',
    desc: "Today's reminders",
    icon: Pill,
    tint: 'bg-amber-50 text-amber-700',
  },
  {
    href: '/care/health/records',
    title: 'Records',
    desc: 'Reports & documents',
    icon: FileText,
    tint: 'bg-sky-50 text-sky-700',
  },
];

export default function CareHome() {
  const router = useRouter();
  const user = useCareAuth((s) => s.user);
  const clearAuth = useCareAuth((s) => s.clearAuth);
  const pending = user && user.status && user.status !== 'ACTIVE';

  return (
    <>
      {/* Slim, generic top bar — no personal name/society, just the wordmark. */}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-gray-100 bg-white/95 px-5 backdrop-blur">
        <span className="text-[16px] font-semibold tracking-tight text-primary-800">
          Marzi Care
        </span>
        <button
          onClick={() => {
            clearAuth();
            router.replace('/care/login');
          }}
          aria-label="Sign out"
          className="-mr-1.5 flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      <CareBody>
        {pending && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[13px] font-medium text-amber-900">Awaiting approval</p>
            <p className="mt-0.5 text-[12px] text-amber-800">
              Your society admin needs to approve your account before you can book appointments or
              log health data.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {QUICK.map((q) => (
            <Link
              key={q.href}
              href={q.href}
              className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors active:bg-gray-50"
            >
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${q.tint}`}>
                <q.icon className="h-5 w-5" />
              </div>
              <p className="mt-3 text-[14px] font-semibold text-gray-950">{q.title}</p>
              <p className="mt-0.5 text-[12px] text-gray-500">{q.desc}</p>
            </Link>
          ))}
        </div>
      </CareBody>

      <BottomNav />
    </>
  );
}
