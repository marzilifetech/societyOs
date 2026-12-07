import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { DocumentRequestService } from './document-request.service';
import { PushService } from '../../common/notification/push.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPush = {
  send: jest.fn(),
  sendToSociety: jest.fn(),
};
const mockPrisma: Record<string, any> = {
  documentRequest: { findFirst: jest.fn(), update: jest.fn() },
  resident: { findUnique: jest.fn() },
};

describe('DocumentRequestService notifications', () => {
  let service: DocumentRequestService;

  beforeEach(async () => {
    const m: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentRequestService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PushService, useValue: mockPush },
      ],
    }).compile();
    service = m.get(DocumentRequestService);
    jest.clearAllMocks();
    mockPush.send.mockResolvedValue({ ok: true });
    mockPush.sendToSociety.mockResolvedValue({ sent: 0, failed: 0, cleaned: 0 });
    mockPrisma.resident.findUnique.mockResolvedValue({ userId: 'u1' });
  });

  it('approve sends DOCUMENT_VERIFIED push to requesting resident', async () => {
    mockPrisma.documentRequest.findFirst.mockResolvedValue({ id: 'd1', residentId: 'r1' });
    mockPrisma.documentRequest.update.mockResolvedValue({ id: 'd1', status: 'DELIVERED' });

    await service.approve('d1', 's1');
    await new Promise((r) => setImmediate(r));

    expect(mockPush.send).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ category: 'account_auth' }),
      expect.objectContaining({ type: 'DOCUMENT_VERIFIED' }),
    );
  });

  it('reject sends DOCUMENT_REJECTED push to requesting resident', async () => {
    mockPrisma.documentRequest.findFirst.mockResolvedValue({ id: 'd2', residentId: 'r1' });
    mockPrisma.documentRequest.update.mockResolvedValue({ id: 'd2', status: 'REJECTED' });

    await service.reject('d2', 's1', 'incomplete');
    await new Promise((r) => setImmediate(r));

    expect(mockPush.send).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ category: 'account_auth' }),
      expect.objectContaining({ type: 'DOCUMENT_REJECTED' }),
    );
  });

  // Approve and reject found the request by id alone: the tenant extension
  // does not scope findUnique or update by id, so one society's office could
  // decide another society's request.
  it.each([
    ['approve', (svc: DocumentRequestService) => svc.approve('d1', 's2', 'https://x/doc.pdf')],
    ['reject', (svc: DocumentRequestService) => svc.reject('d1', 's2', 'No')],
  ])('%s refuses a request of another society', async (_name, act) => {
    mockPrisma.documentRequest.findFirst.mockResolvedValue(null);

    await expect(act(service)).rejects.toBeInstanceOf(NotFoundException);
    expect(mockPrisma.documentRequest.findFirst).toHaveBeenCalledWith({
      where: { id: 'd1', societyId: 's2' },
    });
    expect(mockPrisma.documentRequest.update).not.toHaveBeenCalled();
    expect(mockPush.send).not.toHaveBeenCalled();
  });
});
