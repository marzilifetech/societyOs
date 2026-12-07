import { Test } from '@nestjs/testing';

import { ResidentService } from './resident.service';
import { MarziMediaSigner } from '../../common/storage/marzi-media-signer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

/**
 * The resident directory: every resident who opted in, as a name, a flat and
 * a phone number — read by every resident's app, over the whole society.
 *
 * What would make these fail: reading whole user and flat rows (email, date
 * of birth, address and the rest) for every resident just to print three
 * fields; listing someone who opted out, moved out or was anonymised; or
 * another society's residents.
 */
const findMany = jest.fn();

async function makeService() {
  const moduleRef = await Test.createTestingModule({
    providers: [
      ResidentService,
      { provide: PrismaService, useValue: { resident: { findMany } } },
      { provide: NotificationService, useValue: {} },
      { provide: MarziMediaSigner, useValue: {} },
    ],
  }).compile();
  return moduleRef.get(ResidentService);
}

beforeEach(() => findMany.mockReset());

it('reads only what it shows, for opted-in current residents of this society', async () => {
  findMany.mockResolvedValue([]);
  await (await makeService()).getDirectory('soc-1');

  const args = findMany.mock.calls[0][0];
  expect(args.where).toEqual({
    showInDirectory: true,
    flat: { societyId: 'soc-1' },
    deletedAt: null,
    isAnonymised: false,
  });
  expect(args.include).toBeUndefined();
  expect(args.select).toEqual({
    id: true,
    user: { select: { name: true, phone: true } },
    flat: { select: { block: true, number: true } },
  });
});

it('lists a name, a flat and a phone number', async () => {
  findMany.mockResolvedValue([
    {
      id: 'r1',
      user: { name: 'Asha Rao', phone: '+919800000001' },
      flat: { block: 'B', number: '204' },
    },
    { id: 'r2', user: { name: null, phone: '+919800000002' }, flat: null },
  ]);

  await expect((await makeService()).getDirectory('soc-1')).resolves.toEqual([
    { id: 'r1', name: 'Asha Rao', flat: { block: 'B', number: '204' }, phone: '+919800000001' },
    { id: 'r2', name: 'Resident', flat: { block: '', number: '' }, phone: '+919800000002' },
  ]);
});
