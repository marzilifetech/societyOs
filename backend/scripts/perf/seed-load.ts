/**
 * Seeds a throwaway database at roughly one large society's scale, and mints
 * tokens for the k6 scenarios (README.md). TRUNCATES EVERY TABLE — load-env
 * refuses any database whose name does not end in _load, _test or _e2e.
 *
 *   cd backend/scripts/perf && npx ts-node seed-load.ts
 *
 * Society "Load A": 150 flats, 300 residents, 12 guards, 8 housekeeping, 2
 * admins, 3,000 past visitors, 60 notices, 20 events. A smaller "Load B"
 * exists so every list is a scoped query over more than one society's rows.
 * Tokens (12 h) go to .load-tokens.local.json, which git ignores.
 *
 * Names and phone numbers are made up.
 */
import { PrismaClient } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Sets the shared environment (and refuses a non-throwaway database) before
// anything reads it: the client below, and the token secret in mint().
const { LOAD_DATABASE_URL } = require('./load-env.cjs') as { LOAD_DATABASE_URL: string };

const prisma = new PrismaClient({ datasources: { db: { url: LOAD_DATABASE_URL } } });

const DAY = 24 * 60 * 60 * 1000;
let phoneSeq = 0;
const phone = () => `+9198${String(10_000_000 + phoneSeq++).slice(-8)}`;
const pad = (n: number) => String(n).padStart(3, '0');

type Role = 'RESIDENT' | 'STAFF' | 'ADMIN';
type Minted = { userId: string; token: string };

const mint = (userId: string, role: Role, societyId: string) =>
  jwt.sign({ sub: userId, role, societyId }, process.env.JWT_SECRET as string, {
    expiresIn: '12h',
  });

async function truncateAll() {
  const rows: Array<{ tablename: string }> = await prisma.$queryRawUnsafe(
    `select tablename from pg_tables where schemaname = 'public'`,
  );
  const names = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  if (names) await prisma.$executeRawUnsafe(`truncate table ${names} cascade`);
}

async function users(societyId: string, role: Role, label: string, count: number) {
  return prisma.user.createManyAndReturn({
    data: Array.from({ length: count }, (_, i) => ({
      phone: phone(),
      name: `${label} ${pad(i + 1)}`,
      role,
      societyId,
      status: 'ACTIVE' as const,
    })),
    select: { id: true },
  });
}

async function seedSociety(name: string, opts: { flats: number; visitors: number }) {
  const society = await prisma.society.create({
    data: { name, address: `${name} Road`, city: 'Pune', pincode: '411001' },
  });
  const sid = society.id;
  const blocks = ['A', 'B', 'C', 'D', 'E'];
  const perBlock = Math.ceil(opts.flats / blocks.length);

  const flats = await prisma.flat.createManyAndReturn({
    data: Array.from({ length: opts.flats }, (_, i) => {
      const block = blocks[Math.floor(i / perBlock)];
      const n = (i % perBlock) + 1;
      const floor = Math.ceil(n / 4);
      return { societyId: sid, block, floor, number: `${block}-${floor}0${((n - 1) % 4) + 1}` };
    }),
    select: { id: true },
  });

  // Two residents a flat: an owner and a family member.
  const residentUsers = await users(sid, 'RESIDENT', `${name} Resident`, opts.flats * 2);
  const residents = await prisma.resident.createManyAndReturn({
    data: residentUsers.map((u, i) => ({ userId: u.id, flatId: flats[i % flats.length].id })),
    select: { id: true, userId: true },
  });

  const guardUsers = await users(sid, 'STAFF', `${name} Guard`, 12);
  const keepingUsers = await users(sid, 'STAFF', `${name} Housekeeping`, 8);
  await prisma.staffMember.createMany({
    data: [
      ...guardUsers.map((u) => ({ userId: u.id, societyId: sid, designation: 'Security' })),
      ...keepingUsers.map((u) => ({ userId: u.id, societyId: sid, designation: 'Housekeeping' })),
    ],
  });
  const adminUsers = await users(sid, 'ADMIN', `${name} Admin`, 2);

  // Ninety days of gate traffic, mostly decided, a few still waiting.
  const now = Date.now();
  const statuses = ['APPROVED', 'APPROVED', 'APPROVED', 'REJECTED', 'LEFT_AT_SECURITY'];
  for (let start = 0; start < opts.visitors; start += 1000) {
    // One batch at a time keeps each insert under Postgres's bind-parameter limit.
    // eslint-disable-next-line no-await-in-loop
    await prisma.visitor.createMany({
      data: Array.from({ length: Math.min(1000, opts.visitors - start) }, (_, j) => {
        const i = start + j;
        const pending = i < 20;
        return {
          residentId: residents[i % residents.length].id,
          name: `Visitor ${i + 1}`,
          type: i % 3 === 0 ? ('DELIVERY' as const) : ('GUEST' as const),
          deliveryPartner: i % 3 === 0 ? 'Swiggy' : null,
          approvalStatus: pending ? 'PENDING' : statuses[i % statuses.length],
          status: pending ? ('EXPECTED' as const) : ('CHECKED_OUT' as const),
          createdByStaffId: guardUsers[i % guardUsers.length].id,
          createdAt: new Date(now - (pending ? i * 60_000 : (i / opts.visitors) * 90 * DAY)),
        };
      }),
    });
  }

  await prisma.notice.createMany({
    data: Array.from({ length: 60 }, (_, i) => ({
      societyId: sid,
      title: `Notice ${i + 1}`,
      body: 'Water supply will be off on Sunday morning for tank cleaning.',
      isPinned: i < 2,
      publishedAt: new Date(now - i * 2 * DAY),
      createdAt: new Date(now - i * 2 * DAY),
    })),
  });
  await prisma.event.createMany({
    data: Array.from({ length: 20 }, (_, i) => ({
      societyId: sid,
      title: `Event ${i + 1}`,
      date: new Date(now + (i - 10) * 3 * DAY),
      venue: 'Clubhouse',
      status: 'PUBLISHED' as const,
    })),
  });

  const tokens = (list: Array<{ id: string }>, role: Role): Minted[] =>
    list.map((u) => ({ userId: u.id, token: mint(u.id, role, sid) }));
  return {
    societyId: sid,
    residents: residents.map((r) => ({
      userId: r.userId,
      residentId: r.id,
      token: mint(r.userId, 'RESIDENT', sid),
    })),
    guards: tokens(guardUsers, 'STAFF'),
    admins: tokens(adminUsers, 'ADMIN'),
  };
}

async function main() {
  console.warn(
    `Seeding ${LOAD_DATABASE_URL.replace(/\/\/[^@]*@/, '//***@')} (all tables truncated)`,
  );
  await truncateAll();
  const a = await seedSociety('Load A', { flats: 150, visitors: 3000 });
  await seedSociety('Load B', { flats: 20, visitors: 300 });

  const out = join(__dirname, '.load-tokens.local.json');
  writeFileSync(out, JSON.stringify(a, null, 2));
  console.warn(
    `Wrote ${a.residents.length} resident, ${a.guards.length} guard and ${a.admins.length} admin tokens to ${out}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
