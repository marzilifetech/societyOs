/**
 * The console's realtime connection to the backend's `/events` namespace,
 * written against a minimal socket so it is testable without a browser.
 *
 * EventsGateway authenticates each connection by its access token and puts it
 * in the rooms for its role — an admin is in the society's admin and
 * responders rooms, so every new or changed SOS arrives as `sos:new`. Pages
 * refetch on an event instead of polling every few seconds, and keep a slow
 * poll in case the connection is down.
 *
 * - No session, no connection: the server drops token-less sockets.
 * - The token is read on every handshake, so a refreshed one is used.
 * - The socket lives only while some page listens; the last one to stop
 *   closes it.
 * - When the SERVER ends the connection (an expired or rejected token)
 *   socket.io does not reconnect by itself, so we do — after 5 s, doubling
 *   to a minute while it keeps being refused, back to 5 s once a connection
 *   holds for 10 s. Network drops are socket.io's own to retry.
 */

type Listener = (data: unknown) => void;

/** The part of a socket.io client socket this module uses. */
export type SocketLike = {
  connect(): unknown;
  disconnect(): unknown;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
};

type Connect = (
  url: string,
  options: {
    auth: (cb: (data: object) => void) => void;
    transports: string[];
    tryAllTransports: boolean;
  },
) => SocketLike;

const RECONNECT_BASE_MS = 5_000;
const RECONNECT_MAX_MS = 60_000;
const HEALTHY_AFTER_MS = 10_000;

/** `https://api.example/v1` → `https://api.example/events`. */
export function socketUrlFor(apiBaseUrl: string): string {
  return `${apiBaseUrl.replace(/\/v1\/?$/, '')}/events`;
}

export function createRealtime(deps: {
  url: string;
  getToken: () => string | null;
  connect: Connect;
}) {
  let socket: SocketLike | null = null;
  let listeners = 0;
  let reconnectDelay = RECONNECT_BASE_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let healthyTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (healthyTimer) clearTimeout(healthyTimer);
    reconnectTimer = null;
    healthyTimer = null;
  };

  const ensureSocket = (): SocketLike | null => {
    if (socket) return socket;
    if (!deps.getToken()) return null;
    const s = deps.connect(deps.url, {
      auth: (cb) => cb({ token: deps.getToken() }),
      // A websocket first: it is not subject to CORS, and the gateway's
      // origin list is plain (no wildcard matching, unlike the REST API's).
      // Long-polling is the fallback for a proxy that will not upgrade.
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
    });
    s.on('connect', () => {
      if (healthyTimer) clearTimeout(healthyTimer);
      healthyTimer = setTimeout(() => {
        healthyTimer = null;
        reconnectDelay = RECONNECT_BASE_MS;
      }, HEALTHY_AFTER_MS);
    });
    s.on('disconnect', (reason) => {
      if (healthyTimer) clearTimeout(healthyTimer);
      healthyTimer = null;
      if (reason !== 'io server disconnect' || reconnectTimer) return;
      const delay = reconnectDelay;
      reconnectDelay = Math.min(reconnectDelay * 2, RECONNECT_MAX_MS);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (socket === s && listeners > 0 && deps.getToken()) s.connect();
      }, delay);
    });
    socket = s;
    return s;
  };

  const disconnect = () => {
    clearTimers();
    reconnectDelay = RECONNECT_BASE_MS;
    const s = socket;
    socket = null;
    s?.disconnect();
  };

  /** Listen for a server event while signed in. Returns the unsubscribe. */
  const subscribe = (event: string, listener: Listener): (() => void) => {
    const s = ensureSocket();
    if (!s) return () => {};
    const handler = (data: unknown) => listener(data);
    s.on(event, handler);
    listeners += 1;
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      s.off(event, handler);
      listeners -= 1;
      if (listeners === 0 && socket === s) disconnect();
    };
  };

  return { subscribe, disconnect };
}
