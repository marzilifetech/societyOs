import { Test, TestingModule } from '@nestjs/testing';

import { ResidentService } from './resident.service';
import { MarziMediaSigner } from '../../common/storage/marzi-media-signer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

const mockResident = {
  id: 'res-1',
  userId: 'user-1',
  aadhaar: null,
  panNumber: null,
  idProof: null,
  addressProof: null,
  documentsStatus: 'PENDING',
};

const mockPrisma = {
  resident: {
    findUnique: jest.fn().mockResolvedValue(mockResident),
    findFirst: jest.fn().mockResolvedValue(mockResident),
    update: jest.fn(),
  },
  society: { findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
};

const mockNotifications = {
  notifyUser: jest.fn(),
};

// MarziMediaSigner is used by getMyDocuments to mint short-lived GET URLs
// for private S3 keys. uploadDocuments + getEmergencyContacts paths under
// test here don't touch the signer, but Nest's DI still needs a provider
// at construction time. A bare stub is enough.
const mockMediaSigner = {
  sign: jest.fn().mockResolvedValue(null),
  signMany: jest.fn().mockResolvedValue({}),
};

describe('ResidentService.uploadDocuments', () => {
  let service: ResidentService;

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ResidentService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotifications },
        { provide: MarziMediaSigner, useValue: mockMediaSigner },
      ],
    }).compile();

    service = moduleRef.get<ResidentService>(ResidentService);
    jest.clearAllMocks();
    mockPrisma.resident.findUnique.mockResolvedValue(mockResident);
    mockPrisma.resident.findFirst.mockResolvedValue(mockResident);
  });

  it('persists Aadhaar number as bytes, PAN number, and URLs, and sets UPLOADED status', async () => {
    mockPrisma.resident.update.mockResolvedValue({ ...mockResident, documentsStatus: 'UPLOADED' });

    await service.uploadDocuments('user-1', {
      aadhaarUrl: 'https://bucket.s3.amazonaws.com/uploads/aadhaar/x.jpg',
      aadhaarNumber: '123412341234',
      panUrl: 'https://bucket.s3.amazonaws.com/uploads/pan/x.jpg',
      panNumber: 'ABCDE1234F',
      addressProofUrl: 'https://bucket.s3.amazonaws.com/uploads/address/x.jpg',
    });

    expect(mockPrisma.resident.update).toHaveBeenCalledWith({
      where: { id: 'res-1' },
      data: expect.objectContaining({
        aadhaar: expect.any(Buffer),
        aadhaarUrl: 'https://bucket.s3.amazonaws.com/uploads/aadhaar/x.jpg',
        panNumber: 'ABCDE1234F',
        panUrl: 'https://bucket.s3.amazonaws.com/uploads/pan/x.jpg',
        addressProof: 'https://bucket.s3.amazonaws.com/uploads/address/x.jpg',
        documentsStatus: 'UPLOADED',
      }),
    });
    // Aadhaar bytes contain the digit string
    const callArgs = mockPrisma.resident.update.mock.calls[0][0];
    expect((callArgs.data.aadhaar as Buffer).toString('utf8')).toBe('123412341234');
  });
});

describe('ResidentService.getEmergencyContacts', () => {
  let service: ResidentService;

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ResidentService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotifications },
        { provide: MarziMediaSigner, useValue: mockMediaSigner },
      ],
    }).compile();

    service = moduleRef.get<ResidentService>(ResidentService);
    jest.clearAllMocks();
  });

  it('returns the society config emergencyContacts array', async () => {
    const contacts = [
      { id: 'c1', label: 'Main Gate', phone: '+91 98100 00002' },
      { id: 'c2', label: 'Manager', phone: '+91 98100 00001' },
    ];
    mockPrisma.society.findUnique.mockResolvedValue({
      id: 'soc-1',
      config: { emergencyContacts: contacts },
    });

    const result = await service.getEmergencyContacts('soc-1');
    expect(result).toEqual({ id: 'soc-1', config: { emergencyContacts: contacts } });
  });

  it('drops the placeholder numbers older builds seeded (they do not connect)', async () => {
    mockPrisma.society.findUnique.mockResolvedValue({
      id: 'soc-1',
      config: {
        emergencyContacts: [
          { id: 'ec-security', label: 'Security', phone: '+91-9000000099' },
          { id: 'ec-medical', label: 'Medical', phone: '+91-108' },
          { id: 'real', label: 'Gate', phone: '+91 98100 00002' },
        ],
      },
    });

    const result = await service.getEmergencyContacts('soc-1');
    expect(result.config.emergencyContacts).toEqual([
      { id: 'real', label: 'Gate', phone: '+91 98100 00002' },
    ]);
  });

  it('returns empty array when society has no emergencyContacts configured', async () => {
    mockPrisma.society.findUnique.mockResolvedValue({ id: 'soc-2', config: {} });

    const result = await service.getEmergencyContacts('soc-2');
    expect(result.config.emergencyContacts).toEqual([]);
  });
});

/**
 * Who hears about a resident waiting for approval.
 *
 * Only ADMIN and SUPER_ADMIN were notified. A building admin — the person who
 * actually knows whether someone lives in their block — never heard about a
 * new sign-up there.
 */
describe('ResidentService.onboard — approval notification', () => {
  const prisma = {
    flat: { findFirst: jest.fn() },
    user: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    resident: { upsert: jest.fn() },
    consentLog: { create: jest.fn() },
  };
  const notifications = { notifyUser: jest.fn() };

  it('includes building admins who manage the flat’s block, or every block', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ResidentService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: notifications },
        { provide: MarziMediaSigner, useValue: mockMediaSigner },
      ],
    }).compile();
    const service = moduleRef.get(ResidentService);
    jest.spyOn(service, 'getProfile').mockResolvedValue({} as any);
    prisma.flat.findFirst.mockResolvedValue({ id: 'f1', block: 'B', number: '101' });
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', status: 'PENDING' });
    prisma.user.findMany.mockResolvedValue([{ id: 'admin-1' }, { id: 'badmin-b' }]);

    await service.onboard('u1', 'soc-1', {
      flatId: 'f1',
      name: 'Asha',
      type: 'OWNER' as any,
      consentAccepted: false,
    });

    const { where } = prisma.user.findMany.mock.calls[0][0];
    expect(where.societyId).toBe('soc-1');
    expect(where.OR).toEqual(
      expect.arrayContaining([
        { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
        {
          role: 'BUILDING_ADMIN',
          OR: [{ managedBlocks: { has: 'B' } }, { managedBlocks: { isEmpty: true } }],
        },
      ]),
    );
    expect(notifications.notifyUser).toHaveBeenCalledTimes(2);
  });
});
