import { Injectable, NotFoundException } from '@nestjs/common';

import { CreateFamilyMemberDto, UpdateFamilyMemberDto } from './dto/family-member.dto';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FamilyMemberService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateFamilyMemberDto) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.familyMember.create({
      data: {
        residentId: resident.id,
        name: dto.name,
        phone: dto.phone || null,
        relationship: dto.relationship,
        permissions: (dto.permissions ?? {}) as any,
        isVerified: false,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        bloodGroup: dto.bloodGroup ?? null,
        isEmergencyContact: dto.isEmergencyContact ?? false,
      },
    });
  }

  async findAll(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.familyMember.findMany({
      where: { residentId: resident.id },
      orderBy: { createdAt: 'asc' },
    });
  }

  async update(id: string, userId: string, dto: UpdateFamilyMemberDto) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const member = await this.prisma.familyMember.findUnique({ where: { id } });
    if (!member || member.residentId !== resident.id)
      throw new NotFoundException('Family member not found');

    return this.prisma.familyMember.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.phone && { phone: dto.phone }),
        ...(dto.dateOfBirth !== undefined && {
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        }),
        ...(dto.bloodGroup !== undefined && { bloodGroup: dto.bloodGroup }),
        ...(dto.isEmergencyContact !== undefined && { isEmergencyContact: dto.isEmergencyContact }),
        ...(dto.relationship && { relationship: dto.relationship }),
        ...(dto.permissions && { permissions: dto.permissions as any }),
      },
    });
  }

  async remove(id: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const member = await this.prisma.familyMember.findUnique({ where: { id } });
    if (!member || member.residentId !== resident.id)
      throw new NotFoundException('Family member not found');
    return this.prisma.familyMember.delete({ where: { id } });
  }
}
