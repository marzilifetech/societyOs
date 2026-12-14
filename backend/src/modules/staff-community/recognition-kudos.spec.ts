/**
 * Kudos on the staff recognition board (BRD 4.6 "recognition / shoutout
 * board").
 *
 * POST /staff/community/recognition took an inline body, so the validation
 * pipe checked nothing, and it wrote whatever staffId it was given: a guard
 * could put a staff member of another society on their own society's board,
 * and that person's name then showed to every colleague. What would make
 * these fail: dropping the society check, the self check, or the DTO.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { SendKudosDto } from './dto/staff-community.dto';
import { StaffCommunityController } from './staff-community.controller';
import { StaffCommunityService } from './staff-community.service';

const COLLEAGUE = '3f2b6c1e-8d4a-4f7b-9c2e-1a2b3c4d5e6f';
const ME = '7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

function setup(colleague: { id: string } | null = { id: COLLEAGUE }) {
  const prisma: any = {
    staffMember: {
      findUnique: jest.fn().mockResolvedValue({ id: ME }),
      findFirst: jest.fn().mockResolvedValue(colleague),
    },
    recognition: {
      create: jest
        .fn()
        .mockImplementation(({ data }: any) => Promise.resolve({ id: 'r-1', ...data })),
    },
  };
  return { prisma, svc: new StaffCommunityService(prisma, {} as any, {} as any) };
}

describe('StaffCommunityService.sendKudos', () => {
  it('posts kudos for a colleague of the same society, from the sender', async () => {
    const { prisma, svc } = setup();
    await svc.sendKudos('u-me', 'soc-1', {
      staffId: COLLEAGUE,
      message: 'Stayed late for the drill',
    });
    expect(prisma.staffMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: COLLEAGUE, societyId: 'soc-1' } }),
    );
    expect(prisma.recognition.create).toHaveBeenCalledWith({
      data: {
        societyId: 'soc-1',
        staffId: COLLEAGUE,
        message: 'Stayed late for the drill',
        awardedById: ME,
      },
    });
  });

  it('refuses a staff member of another society, and writes nothing', async () => {
    const { prisma, svc } = setup(null);
    await expect(
      svc.sendKudos('u-me', 'soc-1', { staffId: COLLEAGUE, message: 'Great work' }),
    ).rejects.toMatchObject({
      constructor: NotFoundException,
      response: expect.objectContaining({ code: 'STAFF_NOT_FOUND' }),
    });
    expect(prisma.recognition.create).not.toHaveBeenCalled();
  });

  it('refuses kudos to yourself', async () => {
    const { prisma, svc } = setup({ id: ME });
    await expect(
      svc.sendKudos('u-me', 'soc-1', { staffId: ME, message: 'I did great' }),
    ).rejects.toMatchObject({
      constructor: BadRequestException,
      response: expect.objectContaining({ code: 'KUDOS_TO_SELF' }),
    });
    expect(prisma.recognition.create).not.toHaveBeenCalled();
  });
});

describe('SendKudosDto', () => {
  const errors = async (body: object) =>
    (await validate(plainToInstance(SendKudosDto, body))).map((e) => e.property);

  it('takes a colleague id and a message of 5 to 500 characters', async () => {
    expect(await errors({ staffId: COLLEAGUE, message: 'Great work' })).toEqual([]);
  });

  it.each([
    [{ message: 'Great work' }, 'staffId'],
    [{ staffId: 'not-an-id', message: 'Great work' }, 'staffId'],
    [{ staffId: COLLEAGUE }, 'message'],
    [{ staffId: COLLEAGUE, message: '   ok   ' }, 'message'],
    [{ staffId: COLLEAGUE, message: 'x'.repeat(501) }, 'message'],
  ])('refuses %j (%s)', async (body, field) => {
    expect(await errors(body)).toContain(field);
  });

  it('trims the message before checking and storing it', () => {
    expect(
      plainToInstance(SendKudosDto, { staffId: COLLEAGUE, message: '  Thank you!  ' }).message,
    ).toBe('Thank you!');
  });

  it('is the body type of the route, so the validation pipe checks it', () => {
    const types = Reflect.getMetadata(
      'design:paramtypes',
      StaffCommunityController.prototype,
      'sendKudos',
    ) as unknown[];
    expect(types).toContain(SendKudosDto);
  });
});
