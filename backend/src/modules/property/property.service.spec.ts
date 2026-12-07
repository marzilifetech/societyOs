/**
 * PropertyService — what one resident sees of another, and whose listings.
 *
 * What would make these fail:
 * - any query going back to `include: { user: true }` — every resident
 *   browsing listings received the lister's (and every interested buyer's)
 *   PAN number, Aadhaar and ID-proof URLs, emergency contact, date of birth
 *   and wallet balance;
 * - a listing looked up by id alone — the tenant extension does not scope a
 *   lookup by id, so a resident could open, or register interest in, a
 *   listing in another society;
 * - every failure to record interest reported as "already interested".
 */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PERSON_BRIEF_SELECT, RESIDENT_BRIEF } from '../../common/prisma-selects';

import { PropertyService } from './property.service';

const prisma = {
  propertyListing: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
  propertyInterest: { create: jest.fn() },
  resident: { findFirst: jest.fn(), findUnique: jest.fn() },
};

/** True if the query asks for a whole User row anywhere. */
function asksForWholeUser(args: unknown): boolean {
  return JSON.stringify(args).includes('"user":true');
}

describe('PropertyService', () => {
  let service: PropertyService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new PropertyService(prisma as any);
    const buyer = { id: 'res-buyer', userId: 'u-buyer', flat: { societyId: 'soc-1' } };
    prisma.resident.findFirst.mockResolvedValue(buyer);
    prisma.resident.findUnique.mockResolvedValue(buyer);
  });

  it('lists a society’s listings with each lister’s name, phone and flat only', async () => {
    prisma.propertyListing.findMany.mockResolvedValue([]);
    await service.getListings('soc-1');

    const args = prisma.propertyListing.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ societyId: 'soc-1', status: 'ACTIVE' });
    expect(args.include.resident).toEqual(RESIDENT_BRIEF);
    expect(asksForWholeUser(args)).toBe(false);
  });

  it('opens a listing only in the caller’s society, with buyers shown briefly', async () => {
    prisma.propertyListing.findFirst.mockResolvedValue({ id: 'l1' });
    await service.getListing('l1', 'soc-1');

    const args = prisma.propertyListing.findFirst.mock.calls[0][0];
    expect(args.where).toEqual({ id: 'l1', societyId: 'soc-1' });
    expect(args.include.resident).toEqual(RESIDENT_BRIEF);
    expect(args.include.interests.include.resident).toEqual(RESIDENT_BRIEF);
    expect(asksForWholeUser(args)).toBe(false);
  });

  it('does not open another society’s listing', async () => {
    prisma.propertyListing.findFirst.mockResolvedValue(null);
    await expect(service.getListing('l-other', 'soc-1')).rejects.toThrow(NotFoundException);
  });

  it('registers interest only in a listing in the caller’s society', async () => {
    prisma.propertyListing.findFirst.mockResolvedValue(null);
    await expect(service.contactSeller('l-other', 'u-buyer', 'soc-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.propertyListing.findFirst.mock.calls[0][0].where).toEqual({
      id: 'l-other',
      societyId: 'soc-1',
    });
    expect(prisma.propertyInterest.create).not.toHaveBeenCalled();
  });

  it('shows the buyer the seller’s name, phone and flat only', async () => {
    prisma.propertyListing.findFirst.mockResolvedValue({
      id: 'l1',
      status: 'ACTIVE',
      residentId: 'res-seller',
    });
    prisma.propertyInterest.create.mockResolvedValue({ id: 'i1' });

    await service.contactSeller('l1', 'u-buyer', 'soc-1', 'Is it still available?');

    const args = prisma.propertyInterest.create.mock.calls[0][0];
    expect(args.include.listing.include.resident).toEqual(RESIDENT_BRIEF);
    expect(asksForWholeUser(args)).toBe(false);
  });

  it('says "already interested" only for a repeat, and passes other failures on', async () => {
    prisma.propertyListing.findFirst.mockResolvedValue({
      id: 'l1',
      status: 'ACTIVE',
      residentId: 'res-seller',
    });
    prisma.propertyInterest.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.contactSeller('l1', 'u-buyer', 'soc-1')).rejects.toThrow(
      ConflictException,
    );

    const down = new Error('connection lost');
    prisma.propertyInterest.create.mockRejectedValueOnce(down);
    await expect(service.contactSeller('l1', 'u-buyer', 'soc-1')).rejects.toBe(down);
  });

  it('shows a seller who is interested by name, phone and flat only', async () => {
    prisma.propertyListing.findMany.mockResolvedValue([]);
    await service.getMyListings('u-buyer');

    const args = prisma.propertyListing.findMany.mock.calls[0][0];
    expect(args.include.interests.include.resident).toEqual(RESIDENT_BRIEF);
    expect(asksForWholeUser(args)).toBe(false);
  });

  it('keeps the brief to who they are and how to reach them', () => {
    expect(PERSON_BRIEF_SELECT).toEqual({ id: true, name: true, phone: true });
  });
});
