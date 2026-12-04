const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Upper bound on ONE refresh attempt, headers and body. Without it a refresh
 * stuck on a half-dead mobile connection never settled, and since every 401
 * waits on the one in-flight refresh, the whole app stopped answering until it
 * was killed. An abort counts as a network failure: retried, then
 * 'unavailable' — never a sign-out.
 */
const REFRESH_ATTEMPT_TIMEOUT_MS = 10_000;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface ApiClientConfig {
  baseUrl: string;
  getToken: () => string | null;
  /** Returns the current refresh token if the app supports refresh-token rotation. */
  getRefreshToken?: () => string | null;
  /**
   * Persist a new access/refresh pair, or clear all auth state when called with `null`.
   * Called by the client after a successful refresh, and after a hard auth failure.
   */
  setTokens?: (pair: TokenPair | null) => Promise<void> | void;
  /** Override the refresh endpoint path. Defaults to `/auth/refresh`. */
  refreshUrl?: string;
  /** Called when authentication has hard-failed (refresh attempted and rejected). */
  onUnauthorized?: () => void;
  /** Optional extra headers (e.g. super-admin tenant switch). */
  getExtraHeaders?: () => Record<string, string>;
}

/**
 * Backend error codes that mean "the access token is expired or stale, but
 * the session may still be valid" — refresh and retry once. Anything else
 * (USER_REVOKED, REFRESH_REUSE_DETECTED, malformed token, INVALID_REFRESH)
 * is a hard sign-out.
 *
 * REAUTH_REQUIRED is included because the backend's super-admin tenant-switch
 * gate fires when the access token's `iat` is older than the fresh-login
 * window. A successful refresh produces a token with a new `iat` (fresh by
 * definition), so retrying after refresh passes the gate without needing
 * the user to enter another OTP.
 *
 * REAUTH_REQUIRES_VALID_BEARER fires when the bearer signature is invalid
 * at the middleware pre-check (before JwtAuthGuard). Refreshing produces
 * a fresh, properly-signed bearer that clears this too.
 */
const REFRESHABLE_CODES = new Set([
  'TOKEN_EXPIRED',
  'TOKEN_SKEW',
  'REAUTH_REQUIRED',
  'REAUTH_REQUIRES_VALID_BEARER',
]);

/**
 * 401 codes that are TERMINAL — the session is definitively gone and no
 * refresh attempt can recover it. Anything else on a 401 (including the
 * generic `UNAUTHORIZED` produced by passport-jwt rejections, or a missing
 * code entirely) should attempt a silent refresh ONCE before bouncing the
 * user out. Without this, every transient bearer hiccup — clock skew, a
 * stale token loaded from localStorage one tick before a fresh one — would
 * dump the user back to /login with their refresh token unused.
 */
const TERMINAL_401_CODES = new Set([
  'USER_REVOKED',
  'TOKEN_REVOKED',
  'INVALID_REFRESH',
  'REFRESH_REUSE_DETECTED',
  'ACCOUNT_SUSPENDED',
  'SOCIETY_SUSPENDED',
  'SOCIETY_ARCHIVED',
  'SESSION_TIMEOUT',
]);

/**
 * Outcome of a refresh attempt.
 *
 * `rejected` means the server definitively refused the refresh token (or
 * there is none), so the session is over. `unavailable` means the refresh
 * could not be completed at all (offline, timeouts, the refresh endpoint
 * returning 5xx on every attempt). The session may be perfectly valid, so
 * the caller must NOT sign the user out: they get a connection error and can
 * retry once the network is back.
 */
type RefreshOutcome =
  | { kind: 'refreshed'; accessToken: string }
  | { kind: 'rejected' }
  | { kind: 'unavailable' };

export class ApiClient {
  private config: ApiClientConfig;
  /** In-flight refresh promise — concurrent 401s share a single refresh call. */
  private _refreshInFlight: Promise<RefreshOutcome> | null = null;

  constructor(config: ApiClientConfig) {
    this.config = config;
  }

  /**
   * Refreshes the session now, as a 401 would. The backend re-parks
   * server-side state on every refresh (a resident's Marzi session), so a
   * caller told that state is missing can refresh and retry once.
   *
   * Joins a refresh already running, never a second one. A refused refresh
   * ends the session (tokens wiped, onUnauthorized) exactly as a 401 does; an
   * unreachable server keeps it. Resolves true only when tokens were renewed.
   */
  async refreshSession(): Promise<boolean> {
    // A client built without refresh wiring has nothing to renew.
    if (!this.config.getRefreshToken || !this.config.setTokens) return false;
    const outcome = await this.tryRefresh();
    if (outcome.kind === 'rejected') this.config.onUnauthorized?.();
    return outcome.kind === 'refreshed';
  }

  private async tryRefresh(): Promise<RefreshOutcome> {
    if (!this.config.getRefreshToken || !this.config.setTokens) return { kind: 'rejected' };
    if (this._refreshInFlight) return this._refreshInFlight;

    this._refreshInFlight = (async (): Promise<RefreshOutcome> => {
      let abortTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const refreshToken = this.config.getRefreshToken!();
        if (!refreshToken) return { kind: 'rejected' };
        const url = `${this.config.baseUrl}${this.config.refreshUrl ?? '/auth/refresh'}`;

        // Up to 3 attempts with backoff so a single network blip or transient
        // 5xx on the refresh endpoint does not sign the user out unnecessarily.
        // We only retry on network errors and 5xx — 4xx is treated as terminal
        // immediately (the server has made a definitive decision).
        const MAX_ATTEMPTS = 3;
        const BACKOFF_MS = [0, 400, 1200];
        let res: Response | null = null;
        let lastNetworkError: unknown = null;
        // The attempt that produced `res` stays armed until its body is read.
        let controller: AbortController | null = null;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          if (BACKOFF_MS[attempt] > 0) {
            await new Promise<void>((resolve) => {
              setTimeout(resolve, BACKOFF_MS[attempt]);
            });
          }
          clearTimeout(abortTimer);
          const attemptController = new AbortController();
          controller = attemptController;
          abortTimer = setTimeout(() => attemptController.abort(), REFRESH_ATTEMPT_TIMEOUT_MS);
          try {
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refreshToken }),
              signal: attemptController.signal,
            });
          } catch (err) {
            // Includes the abort above: a stalled attempt is a network failure.
            lastNetworkError = err;
            res = null;
            continue;
          }
          // Retry on 5xx only — 4xx is definitive.
          if (res.status < 500) break;
        }

        if (!res || res.status >= 500) {
          // Every attempt failed at the network layer, or the refresh
          // endpoint kept answering 5xx. Neither says anything about the
          // session, so do NOT wipe tokens — the refresh JWT is still valid
          // and the user can retry when the server is reachable again.
          void lastNetworkError;
          return { kind: 'unavailable' };
        }
        if (!res.ok) {
          // Definitive server rejection — terminal.
          await this.config.setTokens!(null);
          return { kind: 'rejected' };
        }
        const json: any = await res.json().catch(() => null);
        // A body cut off by the abort says nothing about the session.
        if (controller?.signal.aborted) return { kind: 'unavailable' };
        const data = json?.data ?? json;
        const accessToken = data?.accessToken ?? data?.token;
        const newRefresh = data?.refreshToken;
        if (!accessToken || !newRefresh) {
          await this.config.setTokens!(null);
          return { kind: 'rejected' };
        }
        await this.config.setTokens!({ accessToken, refreshToken: newRefresh });
        return { kind: 'refreshed', accessToken };
      } catch {
        // Defensive: anything unexpected — don't wipe tokens. Caller will
        // surface the error path; user can retry.
        return { kind: 'unavailable' };
      } finally {
        clearTimeout(abortTimer);
        this._refreshInFlight = null;
      }
    })();

    return this._refreshInFlight;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    _retried = false,
  ): Promise<T> {
    // Only the PUBLIC auth routes are credential-stripped. Sending stale
    // Authorization or X-Society-Id / X-ReAuth-Token headers to send-otp /
    // verify-otp / refresh trips the backend's tenant-switch reauth gate,
    // returning 400 REAUTH_REQUIRED → infinite refresh loop on the login
    // page itself. The OTHER /auth/* routes (me, reauth, logout) REQUIRE a
    // bearer and must NOT be filtered — stripping credentials there turns
    // a normal dashboard load into a forced sign-out (the very bug we just
    // fixed: /auth/me fired by SocietySwitcher returned 401 in 0ms with no
    // bearer, friendlyError hard-redirected to /login).
    const PUBLIC_AUTH_PATHS = new Set(['/auth/send-otp', '/auth/verify-otp', '/auth/refresh']);
    const isAuthRoute = PUBLIC_AUTH_PATHS.has(path);
    const token = isAuthRoute ? null : this.config.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!isAuthRoute) {
      const extra = this.config.getExtraHeaders?.() ?? {};
      Object.assign(headers, extra);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(`${this.config.baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        throw new Error('The request is taking too long. Please check your internet.');
      }
      throw new Error('Could not reach the server. Please check your connection.');
    } finally {
      clearTimeout(timeoutId);
    }

    // Auth-related failures can land as either 401 (expired/invalid bearer)
    // OR 400 (e.g. REAUTH_REQUIRED — bearer valid but `iat` too old for a
    // privileged action). For 4xx with one of the refreshable codes, attempt
    // a silent refresh + retry once. Pure-401 with no code is treated as
    // legacy/ambiguous and refresh is also tried.
    //
    // BUT: /auth/* routes are the LOGIN flow itself. A 401 there means
    // "your OTP is wrong" or "your account is suspended" — surface the
    // server message inline; do NOT fire onUnauthorized (which would
    // hard-reload /login and lose the entered phone/OTP).
    // A 403 is TERMINAL and must never touch the session.
    //
    // This used to silently refresh + retry, to work around authorisation
    // reading the role from the JWT claim rather than the database: a
    // server-side role change left every existing token asserting the OLD
    // role, 403ing forever because a valid token never refreshes.
    //
    // That root cause is fixed — JwtStrategy.validate() now overrides role,
    // societyId and managedBlocks from the row it loads on every request, and
    // permissions resolve live in PermissionsGuard. No claim can go stale, so
    // the workaround has nothing left to repair.
    //
    // Keeping it was actively harmful, and got worse the moment permissions
    // shipped. A 403 is now the ROUTINE answer for a correctly-scoped admin —
    // an accountant opening a staff page, a block admin opening billing — not
    // a rare error. Every one of those spent a refresh round-trip, and if the
    // refresh itself was rejected, tryRefresh() cleared the tokens as a
    // "terminal server decision". The next call then had no token, returned
    // 401, and fired onUnauthorized() — bouncing a perfectly valid session to
    // /login?reason=session-expired. Being told you cannot see billing must
    // not log you out of the dashboard.

    if (res.status === 401 || res.status === 400) {
      let code: string | undefined;
      let serverBody: any;
      try {
        serverBody = await res.json();
        code = serverBody?.error?.code;
      } catch {
        /* not JSON */
      }

      if (isAuthRoute) {
        // Login-flow 4xx — let the caller render the real error inline.
        const e: any = new Error(serverBody?.error?.message ?? `Request failed: ${res.status}`);
        e.status = res.status;
        e.body = serverBody;
        if (code) e.code = code;
        throw e;
      }

      // 401 default = try refresh, EXCEPT for known-terminal codes (revoked
      // user, suspended society, reused refresh, etc.) where refresh cannot
      // possibly succeed. The generic `UNAUTHORIZED` code emitted by the
      // backend's exception filter for a passport-rejected bearer falls
      // through to "refresh" — that is the path a routinely-expired token
      // takes and the user must NOT be bounced to /login for it.
      //
      // 400 only refreshes when the code is explicitly REFRESHABLE — don't
      // refresh on every random 400.
      const isAuth4xx =
        res.status === 401
          ? !code || !TERMINAL_401_CODES.has(code)
          : !!code && REFRESHABLE_CODES.has(code);

      const canRefresh =
        !_retried && !!this.config.getRefreshToken && !!this.config.setTokens && isAuth4xx;

      if (canRefresh) {
        const outcome = await this.tryRefresh();
        if (outcome.kind === 'refreshed') {
          // Retry once with the fresh token.
          return this.request<T>(method, path, body, true);
        }
        if (outcome.kind === 'unavailable') {
          // The session could not be checked, not "the session is over".
          // Signing out here turned every flaky-network cold start with an
          // expired access token into a forced logout. Same error the
          // request path throws when fetch itself fails, so callers treat it
          // as the connection problem it is.
          throw new Error('Could not reach the server. Please check your connection.');
        }
      }

      // If this wasn't an auth 4xx, fall through to the generic error path
      // below so the caller sees the real message (e.g. validation errors).
      if (res.status === 400 && !isAuth4xx) {
        const e: any = new Error(serverBody?.error?.message ?? `Request failed: 400`);
        e.status = 400;
        e.body = serverBody;
        if (code) e.code = code;
        throw e;
      }

      this.config.onUnauthorized?.();
      const e: any = new Error('Your session ended. Please sign in again.');
      e.status = res.status;
      if (code) e.code = code;
      throw e;
    }

    if (res.status >= 500) {
      // The friendly message stays, but the server's code (its exception
      // filter keeps it on a 5xx for exactly this) travels with the error, so
      // a caller can act on a specific failure — e.g. 503
      // MARZI_SESSION_UNAVAILABLE: refresh the session and retry once.
      const e: any = new Error('Something went wrong. Please try again in a moment.');
      e.status = res.status;
      let serverBody: unknown;
      try {
        serverBody = await res.json();
      } catch {
        /* a non-JSON (or bodiless) 5xx: the friendly message alone */
      }
      if (serverBody !== undefined) e.body = serverBody;
      const code = (serverBody as { error?: { code?: unknown } } | undefined)?.error?.code;
      if (typeof code === 'string') e.code = code;
      throw e;
    }

    if (!res.ok) {
      let message = `Request failed: ${res.status}`;
      let serverBody: any;
      try {
        serverBody = await res.json();
        const envErr = serverBody?.error;
        if (envErr && typeof envErr.message === 'string') {
          message = envErr.message;
        } else if (typeof serverBody?.message === 'string') {
          message = serverBody.message;
        }
      } catch {
        /* ignore non-JSON bodies */
      }
      const e: any = new Error(message);
      e.status = res.status;
      e.body = serverBody;
      const code = serverBody?.error?.code;
      if (typeof code === 'string') {
        e.code = code;
      }
      throw e;
    }

    if (res.status === 204) return undefined as T;
    const json = await res.json();
    // Backend wraps all responses in { data, meta, error }. Unwrap if present.
    return (json?.data !== undefined ? json.data : json) as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', path, body);
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }
}
