import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { AddServiceTaskNoteDto } from './dto/service-request.dto';
import { ServiceRequestService } from './service-request.service';

/**
 * Task notes (BRD §4.5): the staff member on a task writes what happened —
 * "Waiting for the washer", "Resident not home" — and the task screen shows
 * the history, oldest first, with who wrote each one.
 *
 * What would make these fail: someone not on the task adding a note, or one
 * from another society; an empty or very long note stored; notes shown
 * without their author, or newest first.
 */
describe('task notes', () => {
  const prisma = {
    staffMember: { findUnique: jest.fn() },
    serviceRequest: { findUnique: jest.fn() },
    taskNote: { create: jest.fn() },
  };
  const s3 = { publicUrlFor: (key: string) => `https://cdn.example/${key}` };
  const service = new ServiceRequestService(
    prisma as any,
    s3 as any,
    {} as any,
    {} as any,
    {} as any,
  );

  const task = (over: object = {}) => ({
    id: 't1',
    societyId: 'soc1',
    assignedToIds: ['sm-1'],
    status: 'IN_PROGRESS',
    deletedAt: null,
    ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.staffMember.findUnique.mockResolvedValue({ id: 'sm-1', userId: 'u-1' });
    prisma.taskNote.create.mockImplementation(async ({ data }: any) => ({
      id: 'n1',
      createdAt: new Date('2026-12-14T10:00:00Z'),
      ...data,
      staff: { user: { name: 'Ramesh' } },
    }));
  });

  it('the staff member on the task adds a note, returned with their name', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(task());
    const note = await service.addTaskNote('t1', 'u-1', 'soc1', 'Waiting for the washer');
    expect(prisma.taskNote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { serviceRequestId: 't1', staffId: 'sm-1', body: 'Waiting for the washer' },
        select: expect.objectContaining({
          staff: { select: { user: { select: { name: true } } } },
        }),
      }),
    );
    expect(note).toMatchObject({ id: 'n1', staff: { user: { name: 'Ramesh' } } });
  });

  it('refuses someone who is not on the task', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(task({ assignedToIds: ['sm-2'] }));
    await expect(service.addTaskNote('t1', 'u-1', 'soc1', 'Hello there')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.taskNote.create).not.toHaveBeenCalled();
  });

  it('refuses a task in another society', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue(task({ societyId: 'soc2' }));
    await expect(service.addTaskNote('t1', 'u-1', 'soc1', 'Hello there')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.taskNote.create).not.toHaveBeenCalled();
  });

  it('shows the notes oldest first, each with who wrote it', async () => {
    prisma.serviceRequest.findUnique.mockResolvedValue({ ...task(), photos: [], notes: [] });
    (service as any).enrichWithAssignedStaff = async (r: unknown) => r;
    await service.findOneForStaff('t1', 'u-1', 'soc1');
    const { include } = prisma.serviceRequest.findUnique.mock.calls[0][0];
    expect(include.notes.orderBy).toEqual({ createdAt: 'asc' });
    expect(include.notes.select).toMatchObject({
      body: true,
      createdAt: true,
      staff: { select: { user: { select: { name: true } } } },
    });
  });
});

describe('AddServiceTaskNoteDto', () => {
  const check = async (body: object) => {
    const dto = plainToInstance(AddServiceTaskNoteDto, body);
    const errors = await validate(dto);
    return { dto, fields: errors.map((e) => e.property) };
  };

  it('takes a note, trimmed', async () => {
    const { dto, fields } = await check({ body: '  Waiting for the washer  ' });
    expect(fields).toEqual([]);
    expect(dto.body).toBe('Waiting for the washer');
  });

  it.each([
    ['an empty note', { body: '' }],
    ['a note of spaces', { body: '    ' }],
    ['a note over 1000 characters', { body: 'x'.repeat(1001) }],
    ['no note', {}],
  ])('refuses %s', async (_label, body) => {
    expect((await check(body)).fields).toEqual(['body']);
  });
});
