'use client';

import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Building2, Check, ChevronDown, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button, Dialog, Popover, StatusChip, Text, TextField, cn } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { societyStatusView } from '@/lib/societies';
import { useAuthStore } from '@/store/auth.store';

type SocietyRow = {
  id: string;
  name: string;
  city: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
};

type MeResponse = { id: string; totpEnabled?: boolean };
type ReauthResponse = { reauthToken: string; expiresInSeconds: number };

/**
 * Backend's REAUTH_FRESH_WINDOW_SECONDS — must match. The backend default
 * is now 24h: in marzi-mode every refresh re-validates against Marzi
 * server-side, so a valid local bearer IS recent strong auth. Within this
 * window, tenant switches require no extra reauth step.
 *
 * Mirror with a slight cushion so the client always opens the modal a
 * little BEFORE the backend would 400 — avoids the awkward path where
 * the user clicks, no modal opens, then the next API call 400s anyway.
 */
const FRESH_LOGIN_WINDOW_SECONDS = 24 * 60 * 60 - 60; // 24h − 60s safety cushion

function readBearerIat(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem('admin_token');
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload?.iat === 'number' ? payload.iat : null;
  } catch {
    return null;
  }
}

/**
 * SocietySwitcher
 *
 * Lets SUPER_ADMIN re-target every subsequent API call at a different society
 * (via the `X-Society-Id` header set in `api.ts`). We deliberately use a hard
 * reload after a switch — every page caches per-society lists in React Query
 * and partial invalidation across 30+ query keys is more fragile than a full
 * remount. The brief flash is the cost of correctness.
 *
 * C1: every tenant switch now goes through a re-auth modal. The user
 * confirms identity via TOTP (if enabled) or a fresh OTP, the backend
 * issues a one-shot `X-ReAuth-Token`, we stash it in sessionStorage, and
 * the next request consumes it. Replacing the previous trivially-spoofed
 * `X-ReAuth-Confirmed: 1` boolean header.
 */
export function SocietySwitcher() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [selectedId, setSelectedId] = useState(user?.societyId ?? '');
  // C1 reauth modal state
  const [pendingTarget, setPendingTarget] = useState<SocietyRow | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [otpCode, setOtpCode] = useState('');

  useEffect(() => {
    const stored =
      typeof window === 'undefined' ? null : localStorage.getItem('admin_selected_society_id');
    setSelectedId(stored ?? user?.societyId ?? '');
  }, [user?.societyId]);

  const { data: societies = [] } = useQuery({
    queryKey: ['admin-societies', 'switcher'],
    // Include archived & suspended so a super-admin can still reach them.
    queryFn: () => api.get<SocietyRow[]>('/admin/societies?includeArchived=true'),
    enabled: isSuperAdmin,
    staleTime: 60_000,
  });

  // Used by the reauth modal to decide which input to show (TOTP vs OTP).
  const { data: me } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => api.get<MeResponse>('/auth/me'),
    enabled: isSuperAdmin,
    staleTime: 5 * 60_000,
  });

  const reauthMutation = useMutation({
    mutationFn: (creds: { totpCode?: string; otp?: string }) =>
      api.post<ReauthResponse>('/auth/reauth', creds),
    onSuccess: (res) => {
      if (!pendingTarget) return;
      // Stash the token + selection together. Tenant middleware will consume
      // the token on the very first request after reload (api.ts reads it
      // from sessionStorage on every outbound request).
      try {
        sessionStorage.setItem('admin_reauth_token', res.reauthToken);
      } catch {
        // sessionStorage can throw in private mode; fall through and let
        // the next request 400 with REAUTH_REQUIRED so the user retries.
      }
      finalizeSwitch(pendingTarget.id);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  if (!isSuperAdmin) return null;

  const selected = societies.find((s) => s.id === selectedId);
  const isOverriding = selected && selected.id !== user?.societyId;

  const finalizeSwitch = (societyId: string) => {
    if (societyId === user?.societyId) {
      localStorage.removeItem('admin_selected_society_id');
    } else {
      localStorage.setItem('admin_selected_society_id', societyId);
    }
    setPendingTarget(null);
    setTotpCode('');
    setOtpCode('');
    qc.clear();
    window.location.reload();
  };

  const onSwitch = (societyId: string) => {
    // Switching back to the home society — no privileged data shift, no
    // reauth needed.
    if (societyId === user?.societyId) {
      finalizeSwitch(societyId);
      return;
    }
    const target = societies.find((s) => s.id === societyId);
    if (!target) return;

    // Fresh-login fast path: if the current access token was minted within
    // the last FRESH_LOGIN_WINDOW_SECONDS (Marzi OTP happened recently), the
    // backend will accept the switch without a separate reauth token. Skip
    // the modal entirely — much smoother UX for the typical "log in, do
    // multi-society work" flow.
    const iat = readBearerIat();
    const now = Math.floor(Date.now() / 1000);
    const ageSeconds = iat ? now - iat : Number.POSITIVE_INFINITY;
    if (ageSeconds <= FRESH_LOGIN_WINDOW_SECONDS) {
      finalizeSwitch(societyId);
      return;
    }

    // Stale session — fall back to explicit reauth modal.
    setPendingTarget(target);
  };

  const submitReauth = () => {
    const creds: { totpCode?: string; otp?: string } = {};
    if (me?.totpEnabled) {
      if (totpCode.length !== 6) return;
      creds.totpCode = totpCode;
    } else {
      if (!otpCode) return;
      creds.otp = otpCode;
    }
    reauthMutation.mutate(creds);
  };

  const closeReauth = () => {
    setPendingTarget(null);
    setTotpCode('');
    setOtpCode('');
  };

  return (
    <div className="flex flex-col gap-1.5 px-3 pb-3">
      <Text as="span" variant="overline" tone="muted" className="px-1">
        Active society
      </Text>
      <Popover
        title="Switch society"
        trigger={
          <button
            type="button"
            className={cn(
              'flex min-h-12 w-full items-center gap-2 rounded-control border px-3 text-left',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring',
              isOverriding
                ? 'border-tone-warning-border bg-tone-warning'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            <Building2 aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <Text as="span" variant="label" className="min-w-0 flex-1 truncate">
              {selected ? selected.name : 'Loading…'}
            </Text>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        }
      >
        {societies.length === 0 ? (
          <Text tone="muted">No societies.</Text>
        ) : (
          <ul className="m-0 flex max-h-72 list-none flex-col overflow-auto p-0">
            {societies.map((s) => {
              const isSelected = s.id === selectedId;
              const status = s.status ?? 'ACTIVE';
              const view = societyStatusView(status);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSwitch(s.id)}
                    className={cn(
                      'flex min-h-12 w-full items-center gap-2 rounded-control px-2 py-1.5 text-left',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring',
                      isSelected ? 'bg-muted' : 'hover:bg-muted',
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Text as="span" variant="label" className="break-words">
                        {s.name}
                      </Text>
                      <Text as="span" variant="caption" tone="muted">
                        {s.city}
                      </Text>
                    </span>
                    {status !== 'ACTIVE' ? (
                      <StatusChip tone={view.tone}>{view.label}</StatusChip>
                    ) : null}
                    {isSelected ? (
                      <Check aria-label="Current" className="size-4 shrink-0 text-primary-ink" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Popover>
      {isOverriding ? (
        <Text as="span" variant="caption" tone="muted" className="px-1">
          Viewing another society as super admin.
        </Text>
      ) : null}

      {/* C1: reauth dialog — only opens when switching to a different society. */}
      <Dialog
        open={!!pendingTarget}
        onClose={closeReauth}
        size="sm"
        title="Confirm it’s you"
        description={
          pendingTarget
            ? `Switching to ${pendingTarget.name} shows its residents’ data, so confirm your identity first.`
            : undefined
        }
        footer={
          <>
            <Button tone="ghost" onPress={closeReauth}>
              Cancel
            </Button>
            <Button
              loading={reauthMutation.isPending}
              onPress={submitReauth}
              icon={<ShieldCheck aria-hidden="true" />}
              disabled={me?.totpEnabled ? totpCode.length !== 6 : otpCode.length < 4}
            >
              Confirm and switch
            </Button>
          </>
        }
      >
        {me?.totpEnabled ? (
          <TextField
            label="Authenticator code"
            hint="The 6-digit code in your authenticator app."
            keyboardType="number-pad"
            maxLength={6}
            value={totpCode}
            onChangeText={(v) => setTotpCode(v.replace(/\D/g, ''))}
          />
        ) : (
          <TextField
            label="One-time code"
            hint="The code sent to your registered phone."
            keyboardType="number-pad"
            maxLength={6}
            value={otpCode}
            onChangeText={(v) => setOtpCode(v.replace(/\D/g, ''))}
          />
        )}
      </Dialog>
    </div>
  );
}
