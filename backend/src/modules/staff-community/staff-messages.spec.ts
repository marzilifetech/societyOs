/**
 * Staff-to-staff messaging (BRD 4.6 "staff-to-staff messaging within
 * approved groups").
 *
 * The app showed every group as "undefined members" (the API sent memberIds,
 * no count and no last message), every colleague's message without a name
 * (messages carried only senderId), and the send route took an unvalidated
 * string, so an empty or megabyte message was stored. What would make these
 * fail: dropping the count, the last message or a sender's name; letting a
 * non-member read or post; the route not taking the DTO.
 */
import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { SendStaffMessageDto } from './dto/staff-community.dto';
import { StaffCommunityController } from './staff-community.controller';
import { StaffCommunityService } from './staff-community.service';

const AT = new Date('2026-12-14T04:00:00.000Z');
const GROUP = {
  id: 'g-1',
  societyId: 'soc-1',
  name: 'Night guards',
  memberIds: ['sm-me', 'sm-ravi', 'sm-sunil'],
  createdAt: AT,
};

function setup(group: typeof GROUP | null = GROUP) {
  const prisma: any = {
    staffMember: { findUnique: jest.fn().mockResolvedValue({ id: 'sm-me' }) },
    staffMessageGroup: {
      findMany: jest.fn().mockResolvedValue(group ? [group] : []),
      findUnique: jest.fn().mockResolvedValue(group),
    },
    staffMessage: {
      findMany: jest.fn(),
      create: jest.fn().mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'm-9',
          createdAt: AT,
          ...data,
          sender: { id: 'sm-me', user: { name: 'Meena Iyer' } },
        }),
      ),
    },
  };
  const realtime = { emit: jest.fn() };
  return { prisma, realtime, svc: new StaffCommunityService(prisma, {} as any, realtime as any) };
}

describe('my groups', () => {
  it('lists only my groups, each with how many are in it and the last message, by name', async () => {
    const { prisma, svc } = setup();
    prisma.staffMessage.findMany.mockResolvedValue([
      {
        id: 'm-1',
        groupId: 'g-1',
        body: 'Gate 2 light is out',
        createdAt: AT,
        sender: { id: 'sm-ravi', user: { name: 'Ravi Kumar' } },
      },
    ]);
    const groups = await svc.getMyGroups('u-me');
    expect(prisma.staffMessageGroup.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { memberIds: { has: 'sm-me' } } }),
    );
    expect(groups).toEqual([
      expect.objectContaining({
        id: 'g-1',
        name: 'Night guards',
        memberCount: 3,
        lastMessage: { body: 'Gate 2 light is out', createdAt: AT, senderName: 'Ravi Kumar' },
      }),
    ]);
  });

  it('a group nobody has written in has no last message', async () => {
    const { prisma, svc } = setup();
    prisma.staffMessage.findMany.mockResolvedValue([]);
    const [group] = await svc.getMyGroups('u-me');
    expect(group).toEqual(expect.objectContaining({ memberCount: 3, lastMessage: null }));
  });
});

describe('messages', () => {
  it('each message carries its sender’s name, newest first', async () => {
    const { prisma, svc } = setup();
    prisma.staffMessage.findMany.mockResolvedValue([
      {
        id: 'm-2',
        groupId: 'g-1',
        senderId: 'sm-ravi',
        body: 'On my way',
        createdAt: AT,
        sender: { id: 'sm-ravi', user: { name: 'Ravi Kumar' } },
      },
    ]);
    const messages = await svc.getMessages('u-me', 'g-1');
    expect(prisma.staffMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { groupId: 'g-1' }, orderBy: { createdAt: 'desc' } }),
    );
    expect(messages).toEqual([
      {
        id: 'm-2',
        groupId: 'g-1',
        senderId: 'sm-ravi',
        body: 'On my way',
        createdAt: AT,
        senderName: 'Ravi Kumar',
      },
    ]);
  });

  it('someone outside the group can neither read nor post', async () => {
    const { prisma, svc } = setup({ ...GROUP, memberIds: ['sm-ravi'] });
    await expect(svc.getMessages('u-me', 'g-1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.sendMessage('u-me', 'g-1', 'hello')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.staffMessage.create).not.toHaveBeenCalled();
  });

  it('posts as the sender and tells the group, with the sender’s name', async () => {
    const { prisma, realtime, svc } = setup();
    const sent = await svc.sendMessage('u-me', 'g-1', 'Gate 2 light fixed');
    expect(prisma.staffMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { societyId: 'soc-1', groupId: 'g-1', senderId: 'sm-me', body: 'Gate 2 light fixed' },
      }),
    );
    const expected = {
      id: 'm-9',
      societyId: 'soc-1',
      groupId: 'g-1',
      senderId: 'sm-me',
      body: 'Gate 2 light fixed',
      createdAt: AT,
      senderName: 'Meena Iyer',
    };
    expect(sent).toEqual(expected);
    expect(realtime.emit).toHaveBeenCalledWith('staff:msg:g-1', 'staff:msg', expected);
  });
});

describe('SendStaffMessageDto', () => {
  const errors = async (body: object) =>
    (await validate(plainToInstance(SendStaffMessageDto, body))).map((e) => e.property);

  it('takes a message of up to 2000 characters, trimmed', async () => {
    expect(await errors({ body: 'On my way' })).toEqual([]);
    expect(plainToInstance(SendStaffMessageDto, { body: '  hi  ' }).body).toBe('hi');
  });

  it.each([[{}], [{ body: '' }], [{ body: '    ' }], [{ body: 'x'.repeat(2001) }], [{ body: 42 }]])(
    'refuses %j',
    async (body) => {
      expect(await errors(body)).toContain('body');
    },
  );

  it('is the body type of the send route, so the validation pipe checks it', () => {
    const types = Reflect.getMetadata(
      'design:paramtypes',
      StaffCommunityController.prototype,
      'sendMessage',
    ) as unknown[];
    expect(types).toContain(SendStaffMessageDto);
  });
});
