/**
 * What a resident reads about their document requests. The request is stored
 * as an enum type plus a "purpose" built from the app's label and the
 * resident's note; the screens printed the enum ("PAYMENT_CERT", "OTHER") and
 * never the note. And the office's Reject always failed — REJECTED was not a
 * status — so the request stayed "Pending" for good.
 *
 * What would make these fail: a code shown again; the note lost, or the
 * label shown as a note ("Notes: NOC"); Reject writing an unchecked status.
 */
import { DocumentRequestStatus } from '@prisma/client';

import { DocumentRequestService } from './document-request.service';

function setup() {
  const stored: Record<string, unknown>[] = [];
  const prisma = {
    resident: {
      findUnique: jest.fn().mockResolvedValue({ id: 'res-1', userId: 'user-1' }),
    },
    documentRequest: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `d${stored.length + 1}`,
          status: 'PENDING',
          documentUrl: null,
          adminNotes: null,
          createdAt: new Date('2026-12-05T10:00:00.000Z'),
          ...data,
        };
        stored.push(row);
        return row;
      }),
      findMany: jest.fn(async () => stored),
      findUnique: jest.fn(async () => stored[0]),
      findFirst: jest.fn(async () => stored[0]),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...stored[0],
        ...data,
      })),
    },
  };
  const push = { send: jest.fn().mockResolvedValue({ ok: true }) };
  return { service: new DocumentRequestService(prisma as any, push as any), prisma };
}

it('each app label comes back in words, with the resident’s note and only that', async () => {
  const { service } = setup();
  const asked: Array<[string, string | undefined]> = [
    ['Maintenance Receipt', undefined],
    ['Possession Letter', 'Need it for bank loan'],
    ['NOC', undefined],
    ['Other', 'Gas connection letter'],
    ['Society Certificate', undefined],
  ];
  for (const [type, notes] of asked) {
    await service.create('user-1', 'soc-1', { type, ...(notes ? { notes } : {}) } as any);
  }

  const mine = await service.findMy('user-1');

  expect(mine.map((r: any) => [r.type, r.notes])).toEqual([
    ['Maintenance Receipt', null],
    ['Possession Letter', 'Need it for bank loan'],
    ['NOC', null],
    ['Other', 'Gas connection letter'],
    ['Society Certificate', null],
  ]);
});

it('the office can reject a request, with its reason kept', async () => {
  const { service, prisma } = setup();
  await service.create('user-1', 'soc-1', { type: 'NOC' } as any);

  await service.reject('d1', 'soc-1', 'Dues pending');

  expect(prisma.documentRequest.update).toHaveBeenCalledWith({
    where: { id: 'd1' },
    data: { status: DocumentRequestStatus.REJECTED, adminNotes: 'Dues pending' },
  });
});
