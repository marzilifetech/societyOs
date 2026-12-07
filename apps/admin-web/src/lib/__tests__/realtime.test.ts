import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { createRealtime, socketUrlFor, type SocketLike } from '@/lib/realtime';

/**
 * The console's one realtime connection, to the backend's `/events` namespace.
 *
 * What would make these fail: connecting with no session (the server drops
 * token-less sockets), reusing a stale token on reconnect, leaving a socket
 * open after the last live page closed, not coming back after the server
 * ends the connection (socket.io does not reconnect by itself then), or
 * retrying a rejected token every few seconds forever.
 */

type Handler = (...args: unknown[]) => void;

function fakeSocket() {
  const handlers = new Map<string, Handler[]>();
  const socket = {
    connected: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    on(event: string, h: Handler) {
      handlers.set(event, [...(handlers.get(event) ?? []), h]);
      return socket;
    },
    off: vi.fn((event: string, h: Handler) => {
      handlers.set(
        event,
        (handlers.get(event) ?? []).filter((x) => x !== h),
      );
      return socket;
    }),
    fire(event: string, ...args: unknown[]) {
      (handlers.get(event) ?? []).forEach((h) => h(...args));
    },
  };
  return socket;
}

describe('createRealtime', () => {
  let token: string | null;
  let socket: ReturnType<typeof fakeSocket>;
  type Auth = (cb: (data: object) => void) => void;
  type ConnectFn = (
    url: string,
    options: { auth: Auth; transports: string[]; tryAllTransports: boolean },
  ) => SocketLike;
  let connect: Mock<ConnectFn>;
  let auth: Auth | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    token = 'tok-1';
    socket = fakeSocket();
    connect = vi.fn<ConnectFn>((_url, options) => {
      auth = options.auth;
      return socket as unknown as SocketLike;
    });
  });
  afterEach(() => vi.useRealTimers());

  const make = () =>
    createRealtime({ url: 'https://api.example/events', getToken: () => token, connect });

  /** What the server would receive as the handshake's auth on (re)connect. */
  const handshakeToken = () => {
    let sent: unknown;
    auth?.((data) => {
      sent = data;
    });
    return sent;
  };

  it('does not connect without a session', () => {
    token = null;
    const rt = make();
    const unsubscribe = rt.subscribe('sos:new', () => {});
    expect(connect).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('connects once, to /events, and delivers the event to every listener', () => {
    const rt = make();
    const a = vi.fn();
    const b = vi.fn();
    rt.subscribe('sos:new', a);
    rt.subscribe('sos:new', b);

    expect(connect).toHaveBeenCalledTimes(1);
    expect(connect.mock.calls[0][0]).toBe('https://api.example/events');
    // A websocket is not subject to CORS (the gateway's origin list is plain,
    // without the REST API's wildcard matching); long-polling is the fallback
    // for a proxy that will not upgrade.
    expect(connect.mock.calls[0][1]).toMatchObject({
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
    });
    socket.fire('sos:new', { id: 'a1' });
    expect(a).toHaveBeenCalledWith({ id: 'a1' });
    expect(b).toHaveBeenCalledWith({ id: 'a1' });
  });

  it('reads the token fresh for every handshake', () => {
    make().subscribe('sos:new', () => {});
    expect(handshakeToken()).toEqual({ token: 'tok-1' });
    token = 'tok-2';
    expect(handshakeToken()).toEqual({ token: 'tok-2' });
  });

  it('closes the connection when the last live page stops listening', () => {
    const rt = make();
    const offA = rt.subscribe('sos:new', () => {});
    const offB = rt.subscribe('sos:new', () => {});
    offA();
    expect(socket.disconnect).not.toHaveBeenCalled();
    offB();
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('comes back after the server ends the connection, backing off while it is refused', () => {
    make().subscribe('sos:new', () => {});

    socket.fire('disconnect', 'io server disconnect');
    vi.advanceTimersByTime(4_999);
    expect(socket.connect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);

    // Accepted for a moment, then dropped again: the delay doubles.
    socket.fire('connect');
    socket.fire('disconnect', 'io server disconnect');
    vi.advanceTimersByTime(9_999);
    expect(socket.connect).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
  });

  it('starts again from the short delay once a connection has held', () => {
    make().subscribe('sos:new', () => {});
    socket.fire('disconnect', 'io server disconnect');
    vi.advanceTimersByTime(5_000);
    socket.fire('connect');
    vi.advanceTimersByTime(10_000);

    socket.fire('disconnect', 'io server disconnect');
    vi.advanceTimersByTime(5_000);
    expect(socket.connect).toHaveBeenCalledTimes(2);
  });

  it('leaves network drops to socket.io, which retries those itself', () => {
    make().subscribe('sos:new', () => {});
    socket.fire('disconnect', 'transport close');
    vi.advanceTimersByTime(120_000);
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('does not reconnect a session that has signed out', () => {
    make().subscribe('sos:new', () => {});
    token = null;
    socket.fire('disconnect', 'io server disconnect');
    vi.advanceTimersByTime(120_000);
    expect(socket.connect).not.toHaveBeenCalled();
  });
});

describe('socketUrlFor', () => {
  it('is the API origin with the /events namespace', () => {
    expect(socketUrlFor('https://society-dev.marzitech.in/v1')).toBe(
      'https://society-dev.marzitech.in/events',
    );
    expect(socketUrlFor('http://localhost:3000/v1/')).toBe('http://localhost:3000/events');
  });
});
