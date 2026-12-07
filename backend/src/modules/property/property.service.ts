import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { RESIDENT_BRIEF } from '../../common/prisma-selects';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PropertyService {
  constructor(private prisma: PrismaService) {}

  async getListings(societyId: string) {
    return this.prisma.propertyListing.findMany({
      where: { societyId, status: 'ACTIVE' },
      // Other residents see the lister's name, phone and flat — not the
      // whole User and Resident rows, which carry PAN, Aadhaar and ID-proof
      // URLs, emergency contact, date of birth and wallet balance.
      include: { resident: RESIDENT_BRIEF },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getListing(id: string, societyId: string) {
    // By id AND society: the tenant extension does not scope a lookup by id.
    const listing = await this.prisma.propertyListing.findFirst({
      where: { id, societyId },
      include: {
        resident: RESIDENT_BRIEF,
        interests: { include: { resident: RESIDENT_BRIEF } },
      },
    });
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }

  async createListing(userId: string, societyId: string, dto: any) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.propertyListing.create({
      data: {
        societyId,
        residentId: resident.id,
        areaSqft: dto.areaSqft,
        price: dto.price,
        furnished: dto.furnished ?? false,
        description: dto.description,
        photos: dto.photos ?? [],
        status: 'ACTIVE',
      },
    });
  }

  async contactSeller(listingId: string, userId: string, societyId: string, message?: string) {
    const listing = await this.prisma.propertyListing.findFirst({
      where: { id: listingId, societyId },
    });
    if (!listing || listing.status !== 'ACTIVE') throw new NotFoundException('Listing not found');

    const buyer = await requireResidentByUserId(this.prisma, userId);
    if (buyer.id === listing.residentId) {
      throw new ConflictException('Cannot contact your own listing');
    }

    try {
      return await this.prisma.propertyInterest.create({
        data: { listingId, residentId: buyer.id, message },
        include: { listing: { include: { resident: RESIDENT_BRIEF } } },
      });
    } catch (err) {
      // Only the unique (listing, resident) pair means "already interested";
      // anything else is a real failure and must not be reported as that.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Already expressed interest in this listing');
      }
      throw err;
    }
  }

  async getMyRental(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const listing = await this.prisma.propertyListing.findFirst({
      where: { residentId: resident.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    if (!listing) return null;
    return {
      id: listing.id,
      rentAmount: Number(listing.price),
      availableFrom: listing.createdAt,
      furnished: listing.furnished,
      description: listing.description ?? undefined,
      status: listing.status,
      createdAt: listing.createdAt,
    };
  }

  async getMyListings(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.propertyListing.findMany({
      where: { residentId: resident.id },
      include: { interests: { include: { resident: RESIDENT_BRIEF } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async closeListing(id: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const listing = await this.prisma.propertyListing.findUnique({ where: { id } });
    if (!listing || listing.residentId !== resident.id)
      throw new NotFoundException('Listing not found');
    return this.prisma.propertyListing.update({ where: { id }, data: { status: 'WITHDRAWN' } });
  }
}
