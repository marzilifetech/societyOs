import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ResidentType, UserStatus } from '@prisma/client';

import { MarziMediaSigner } from '../../common/storage/marzi-media-signer.service';
import { findResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { PLACEHOLDER_EMERGENCY_PHONES } from '../society/society-seeder.service';

@Injectable()
export class ResidentService {
  private readonly logger = new Logger(ResidentService.name);

  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService,
    private mediaSigner: MarziMediaSigner,
  ) {}

  async getProfile(userId: string) {
    const resident = await findResidentByUserId(this.prisma, userId);
    if (!resident) {
      // Observability: an ACTIVE user without a Resident row is a manual-edit
      // mismatch (admin set status without creating the row) — the app's root
      // tabs guard redirects them to pending-approval, but we log it here so
      // we can spot recurring incidents in the backend log without crawling
      // the database. We don't change behaviour — the 404 still throws.
      const user = await this.prisma.user
        .findUnique({ where: { id: userId }, select: { status: true } })
        .catch(() => null);
      if (user?.status === UserStatus.ACTIVE) {
        this.logger.warn(
          `Active user without Resident row: userId=${userId}. Status==ACTIVE but no resident profile — onboarding likely skipped or manually edited.`,
        );
      }
      throw new NotFoundException('Resident profile not found');
    }
    return resident;
  }

  /**
   * Society residents' birthdays (the app groups Today / This Week / Next Week).
   *
   * - Reads the date from either record: onboarding writes User.dateOfBirth, so
   *   residents added through the app or a CSV import were never listed.
   * - Only current, active residents.
   * - Month and day only: the full date of birth (age) went to every resident.
   *   The year is fixed to 2000 and the time to midday UTC, so the shipped app
   *   (`new Date(date)`, then month/day in IST) shows the same day.
   */
  async getBirthdays(societyId: string) {
    const residents = await this.prisma.resident.findMany({
      where: {
        flat: { societyId },
        deletedAt: null,
        user: { status: UserStatus.ACTIVE },
        OR: [{ dateOfBirth: { not: null } }, { user: { dateOfBirth: { not: null } } }],
      },
      select: {
        id: true,
        dateOfBirth: true,
        user: { select: { name: true, dateOfBirth: true } },
        flat: { select: { block: true, number: true } },
      },
    });
    return residents.flatMap((r) => {
      const dob = r.dateOfBirth ?? r.user?.dateOfBirth;
      if (!dob) return [];
      return [
        {
          id: r.id,
          name: r.user?.name ?? 'Resident',
          flat: `${r.flat.block}-${r.flat.number}`,
          date: birthdayWithoutYear(dob),
        },
      ];
    });
  }

  async updateProfile(
    userId: string,
    data: {
      name?: string;
      email?: string;
      emergencyContactName?: string;
      emergencyContactPhone?: string;
    },
  ) {
    const resident = await this.getProfile(userId);

    await this.prisma.user.update({
      where: { id: userId },
      data: { name: data.name, email: data.email },
    });

    if (data.emergencyContactName || data.emergencyContactPhone) {
      await this.prisma.resident.update({
        where: { userId },
        data: {
          emergencyContact: {
            name: data.emergencyContactName ?? (resident.emergencyContact as any)?.name,
            phone: data.emergencyContactPhone ?? (resident.emergencyContact as any)?.phone,
          },
        },
      });
    }

    return this.getProfile(userId);
  }

  async onboard(
    userId: string,
    societyId: string,
    data: {
      flatId: string;
      name: string;
      type: ResidentType;
      email?: string;
      emergencyContactName?: string;
      emergencyContactPhone?: string;
      consentAccepted: boolean;
    },
  ) {
    const flat = await this.prisma.flat.findFirst({
      where: { id: data.flatId, societyId },
    });

    if (!flat) {
      throw new BadRequestException('Selected flat does not belong to your society');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const emergencyContact =
      data.emergencyContactName || data.emergencyContactPhone
        ? {
            name: data.emergencyContactName ?? '',
            phone: data.emergencyContactPhone ?? '',
          }
        : undefined;

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email,
        status: user.status === UserStatus.ACTIVE ? UserStatus.ACTIVE : UserStatus.PENDING,
      },
    });

    await this.prisma.resident.upsert({
      where: { userId },
      create: {
        userId,
        flatId: data.flatId,
        type: data.type,
        emergencyContact,
      },
      update: {
        flatId: data.flatId,
        type: data.type,
        emergencyContact,
      },
    });

    // Notify admins of new pending resident via the full push pipeline
    // (category-aware, preference-checked, logged to the inbox). Token
    // resolution happens inside the pipeline, so no fcmToken filter here.
    // Building admins too — the ones managing this block, or every block (an
    // empty list). Only ADMIN/SUPER_ADMIN used to hear, so the person who
    // knows who lives in the block never saw the sign-up.
    const admins = await this.prisma.user.findMany({
      where: {
        societyId,
        OR: [
          { role: { in: ['ADMIN', 'SUPER_ADMIN'] as any } },
          {
            role: 'BUILDING_ADMIN' as any,
            OR: [{ managedBlocks: { has: flat.block } }, { managedBlocks: { isEmpty: true } }],
          },
        ],
      },
      select: { id: true },
    });
    for (const adminUser of admins) {
      await this.notificationService.notifyUser(
        adminUser.id,
        'New Resident Pending Approval',
        `${data.name} has registered for Flat ${flat.block}-${flat.number}. Please review.`,
        { category: 'account_auth', data: { type: 'NEW_RESIDENT_PENDING', userId } },
      );
    }

    if (data.consentAccepted) {
      await this.prisma.consentLog.create({
        data: {
          userId,
          action: 'RESIDENT_ONBOARDING_CONSENT',
          details: {
            flatId: data.flatId,
            residentType: data.type,
          },
        },
      });
    }

    return this.getProfile(userId);
  }

  async findBySociety(societyId: string, managedBlocks?: string[]) {
    const blockWhere = managedBlocks?.length ? { flat: { block: { in: managedBlocks } } } : {};
    return this.prisma.resident.findMany({
      where: { user: { societyId }, ...blockWhere },
      include: { user: true, flat: true },
    });
  }

  async uploadDocuments(
    userId: string,
    data: {
      aadhaarUrl?: string;
      aadhaarNumber?: string;
      panUrl?: string;
      panNumber?: string;
      idProofUrl?: string;
      addressProofUrl?: string;
    },
  ) {
    const resident = await findResidentByUserId(this.prisma, userId);
    if (!resident) throw new NotFoundException('Resident profile not found');

    // TODO(security): encrypt Aadhaar number at rest. For now we store it
    // as raw bytes — the Aadhaar column is typed as Bytes? so callers must
    // serialize. When the encryption helper lands, wrap the buffer here.
    const aadhaarBytes = data.aadhaarNumber ? Buffer.from(data.aadhaarNumber, 'utf8') : undefined;

    return this.prisma.resident.update({
      where: { id: resident.id },
      data: {
        ...(aadhaarBytes ? { aadhaar: aadhaarBytes } : {}),
        ...(data.aadhaarUrl !== undefined ? { aadhaarUrl: data.aadhaarUrl } : {}),
        ...(data.panNumber ? { panNumber: data.panNumber } : {}),
        ...(data.panUrl !== undefined ? { panUrl: data.panUrl } : {}),
        ...(data.idProofUrl !== undefined ? { idProof: data.idProofUrl } : {}),
        ...(data.addressProofUrl !== undefined ? { addressProof: data.addressProofUrl } : {}),
        documentsStatus: 'UPLOADED' as any,
      },
    });
  }

  async getDocumentsStatus(userId: string) {
    const resident = await findResidentByUserId(this.prisma, userId);
    if (!resident) throw new NotFoundException('Resident profile not found');

    return {
      idProof: resident.idProof,
      addressProof: resident.addressProof,
      status: resident.documentsStatus,
    };
  }

  async getMyDocuments(userId: string) {
    const resident = await findResidentByUserId(this.prisma, userId);
    if (!resident) throw new NotFoundException('Resident profile not found');

    const aadhaarLast4 =
      resident.aadhaar && resident.aadhaar.length >= 4
        ? Buffer.from(resident.aadhaar as unknown as Uint8Array)
            .toString('utf8')
            .slice(-4)
        : null;

    // Same private-S3 signing as the admin viewer — short-lived (15 min) GET
    // URLs so the resident can inspect what they uploaded without us exposing
    // a permanent link.
    const signed = await this.mediaSigner.signMany({
      aadhaarUrl: (resident as any).aadhaarUrl,
      panUrl: (resident as any).panUrl,
      idProofUrl: resident.idProof,
      addressProofUrl: resident.addressProof,
    });

    return {
      status: resident.documentsStatus,
      aadhaarLast4,
      aadhaarUrl: signed.aadhaarUrl,
      panNumber: resident.panNumber,
      panUrl: signed.panUrl,
      idProofUrl: signed.idProofUrl,
      addressProofUrl: signed.addressProofUrl,
    };
  }

  async getDirectory(societyId: string) {
    const residents = await this.prisma.resident.findMany({
      where: {
        showInDirectory: true,
        flat: { societyId },
        deletedAt: null,
        isAnonymised: false,
      },
      // The three fields it shows, not every resident's whole user row.
      select: {
        id: true,
        user: { select: { name: true, phone: true } },
        flat: { select: { block: true, number: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return residents.map((r) => ({
      id: r.id,
      name: r.user?.name ?? 'Resident',
      flat: { block: r.flat?.block ?? '', number: r.flat?.number ?? '' },
      phone: r.user?.phone,
    }));
  }

  async getEmergencyContacts(societyId: string) {
    const society = await this.prisma.society.findUnique({ where: { id: societyId } });
    if (!society) throw new NotFoundException('Society not found');
    const config = (society.config as Record<string, unknown> | null) ?? {};
    const contacts = ((config.emergencyContacts as { phone?: unknown }[] | undefined) ?? []).filter(
      (c) => !PLACEHOLDER_EMERGENCY_PHONES.has(String(c?.phone ?? '').trim()),
    );
    // Surface a shape consistent with admin-web's existing settings UI.
    return { id: society.id, config: { emergencyContacts: contacts } };
  }

  async setDirectoryVisibility(userId: string, visible: boolean) {
    const resident = await findResidentByUserId(this.prisma, userId);
    if (!resident) throw new NotFoundException('Resident profile not found');
    return this.prisma.resident.update({
      where: { userId },
      data: { showInDirectory: visible },
      select: { id: true, showInDirectory: true },
    });
  }
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** A birthday's month and day as an ISO date in the year 2000 (no age). */
export function birthdayWithoutYear(dob: Date): string {
  // Read the calendar day in IST: rows hold either UTC midnight or an IST
  // midnight sent as UTC (18:30 the day before), and both land on the right day.
  const ist = new Date(dob.getTime() + IST_OFFSET_MS);
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return `2000-${mm}-${dd}T12:00:00.000Z`;
}
