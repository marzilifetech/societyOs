/**
 * Offline task viewing (BRD 4.8 "offline mode for task viewing; syncs on
 * reconnection"). The react-query cache is written to the phone, so a guard
 * with no signal still sees today's tasks and shift. Only those: salary,
 * visitors and documents never touch the disk of a shared phone.
 */
import { persistQueryClient } from '@tanstack/react-query-persist-client';

jest.mock('@tanstack/react-query-persist-client', () => ({ persistQueryClient: jest.fn() }));
jest.mock('../src/lib/app-version', () => ({ APP_VERSION_LABEL: 'v9.9.9 (99)' }));

type PersistArgs = {
  maxAge: number;
  buster: string;
  dehydrateOptions: {
    shouldDehydrateQuery: (q: { queryKey: unknown[]; state: { status: string } }) => boolean;
  };
};

function start(): PersistArgs {
  let args: PersistArgs | undefined;
  jest.isolateModules(() => {
    (persistQueryClient as jest.Mock).mockClear();
    const { startQueryPersistence } = require('../src/lib/query-client');
    startQueryPersistence();
    startQueryPersistence();
    expect(persistQueryClient).toHaveBeenCalledTimes(1);
    args = (persistQueryClient as jest.Mock).mock.calls[0][0] as PersistArgs;
  });
  return args as PersistArgs;
}

const query = (key: string, status = 'success') => ({
  queryKey: [key, 'any'],
  state: { status },
});

describe('the offline cache', () => {
  it('keeps my tasks, today’s shift, the home summary and the profile brief', () => {
    const { dehydrateOptions } = start();
    for (const key of ['my-tasks', 'shifts-today', 'staff-summary', 'staff-profile-brief']) {
      expect(dehydrateOptions.shouldDehydrateQuery(query(key))).toBe(true);
    }
  });

  it('never stores salary, visitors, documents or anything not listed', () => {
    const { dehydrateOptions } = start();
    for (const key of ['salary-slips', 'visitors', 'documents', 'msg-groups', 'my-tasks-extra']) {
      expect(dehydrateOptions.shouldDehydrateQuery(query(key))).toBe(false);
    }
  });

  it('never stores a failed or unfinished load, so an error is not replayed offline', () => {
    const { dehydrateOptions } = start();
    expect(dehydrateOptions.shouldDehydrateQuery(query('my-tasks', 'error'))).toBe(false);
    expect(dehydrateOptions.shouldDehydrateQuery(query('my-tasks', 'pending'))).toBe(false);
  });

  it('drops a cache written by another build, and anything older than a day', () => {
    const { buster, maxAge } = start();
    expect(buster).toBe('v9.9.9 (99)');
    expect(maxAge).toBe(24 * 60 * 60 * 1000);
  });

  it('keeps a cached query in memory as long as on disk, so it is still there offline', () => {
    jest.isolateModules(() => {
      const { queryClient } = require('../src/lib/query-client');
      expect(queryClient.getDefaultOptions().queries.gcTime).toBe(24 * 60 * 60 * 1000);
    });
  });
});
