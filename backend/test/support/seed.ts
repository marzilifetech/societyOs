import './env';

import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

/**
 * Two complete, independent societies.
 *
 * Two is the minimum that can prove tenant isolation: with one society every query looks
 * correctly scoped, because there is no other society's data to leak. Every cross-tenant
 * assertion in the generated suite is "A's token must not reach B's row".
 *
 * Seeding runs with no tenant context, so the Prisma tenant extension takes its
 * `if (!societyId) return query(args)` passthrough and writes land unscoped — which is what
 * a fixture needs.
 */
export interface SeededActor {
  userId: string;
  token: string;
  role: string;
}

export interface SeededSociety {
  societyId: string;
  flatId: string;
  residentId: string;
  staffMemberId: string;
  admin: SeededActor;
  resident: SeededActor;
  staff: SeededActor;
}

export interface Seed {
  a: SeededSociety;
  b: SeededSociety;
  superAdmin: SeededActor;
}

/** Tables are truncated in dependency-free order via a single CASCADE. */
export async function resetDatabase(prisma: any): Promise<void> {
  const rows: Array<{ tablename: string }> = await prisma.$queryRawUnsafe(
    `select tablename from pg_tables where schemaname = 'public'`,
  );
  const names = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  if (names) await prisma.$executeRawUnsafe(`truncate table ${names} cascade`);
}

let phoneCounter = 0;
const nextPhone = () => `+9199${String(10_000_000 + phoneCounter++).slice(0, 8)}`;

export async function seedTwoSocieties(app: INestApplication): Promise<Seed> {
  const { PrismaService } = await import('../../src/prisma/prisma.service');
  const prisma: any = app.get(PrismaService);
  const jwt = app.get(JwtService);

  await resetDatabase(prisma);

  // The strategy re-reads role/societyId from the DB, so the token only needs `sub`.
  // Including role/societyId anyway keeps it shaped like a real login token.
  const mint = (userId: string, role: string, societyId: string) =>
    jwt.sign({ sub: userId, role, societyId }, { secret: process.env.JWT_SECRET, expiresIn: '1h' });

  async function makeSociety(label: string): Promise<SeededSociety> {
    const society = await prisma.society.create({
      data: {
        name: `E2E Society ${label}`,
        address: `${label} Road`,
        city: 'Pune',
        pincode: '411001',
        // status defaults to ACTIVE; JwtStrategy rejects non-ACTIVE societies.
      },
    });

    const mkUser = async (role: string) =>
      prisma.user.create({
        data: { phone: nextPhone(), role, societyId: society.id, name: `${label} ${role}` },
      });

    const adminUser = await mkUser('ADMIN');
    const residentUser = await mkUser('RESIDENT');
    const staffUser = await mkUser('STAFF');

    const flat = await prisma.flat.create({
      data: { societyId: society.id, block: label, floor: 1, number: `${label}-101` },
    });
    const resident = await prisma.resident.create({
      data: { userId: residentUser.id, flatId: flat.id },
    });
    const staffMember = await prisma.staffMember.create({
      data: { userId: staffUser.id, societyId: society.id, designation: 'Security' },
    });

    return {
      societyId: society.id,
      flatId: flat.id,
      residentId: resident.id,
      staffMemberId: staffMember.id,
      admin: {
        userId: adminUser.id,
        role: 'ADMIN',
        token: mint(adminUser.id, 'ADMIN', society.id),
      },
      resident: {
        userId: residentUser.id,
        role: 'RESIDENT',
        token: mint(residentUser.id, 'RESIDENT', society.id),
      },
      staff: {
        userId: staffUser.id,
        role: 'STAFF',
        token: mint(staffUser.id, 'STAFF', society.id),
      },
    };
  }

  const a = await makeSociety('A');
  const b = await makeSociety('B');

  // SUPER_ADMIN lives in society A here; the strategy exempts the role from the
  // society-status gate, so its home society does not matter for these tests.
  const su = await prisma.user.create({
    data: {
      phone: nextPhone(),
      role: 'SUPER_ADMIN',
      societyId: a.societyId,
      name: 'E2E SuperAdmin',
    },
  });

  return {
    a,
    b,
    superAdmin: {
      userId: su.id,
      role: 'SUPER_ADMIN',
      token: jwt.sign(
        { sub: su.id, role: 'SUPER_ADMIN', societyId: a.societyId },
        { secret: process.env.JWT_SECRET, expiresIn: '1h' },
      ),
    },
  };
}
