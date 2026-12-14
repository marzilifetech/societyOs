import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { UserStatus, VisitorStatus, VisitorType } from '@prisma/client';

import { GATE_PROMPT_TTL_MS } from '../../common/notification/push-message';
import { PushService } from '../../common/notification/push.service';
import { formatIstFriendly } from '../../common/utils/ist-time.util';
import { PrismaService } from '../../prisma/prisma.service';

const SWEEP_EVERY_MS = 5 * 60_000;
/** Older than this is not news: the first run after a deploy or an outage stays quiet. */
const LOOKBACK_MS = 2 * 60 * 60_000;
const MAX_PER_SWEEP = 200;

const dedupKeyOf = (visitorId: string) => `delivery-missed:${visitorId}`;

/** "Other: Porter" (free text at the gate) reads as "Porter". */
const partnerLabel = (value: string | null | undefined) =>
  value?.replace(/^Other:\s*/i, '').trim() || undefined;

/**
 * Missed-delivery alerts (BRD 3.1.1 "Delivery management: … missed delivery
 * alerts"). The gate asks the household about a delivery; that prompt lapses
 * after GATE_PROMPT_TTL_MS. A delivery still unanswered then — not decided by
 * anyone, not let in by the guard — gets one more push to the same household:
 * "You missed a delivery from Amazon". Tapping it opens the request, which
 * can still be answered if the courier is waiting.
 *
 * It only tells; it never changes the visitor, so the guard can still check
 * them in. Once per delivery: the notification log's dedupKey survives a
 * restart, and `alerted` covers a send that wrote no log row (a muted
 * category). Runs outside a request, across societies; each alert goes only
 * to the delivery's own flat.
 */
@Injectable()
export class MissedDeliveryAlerts implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MissedDeliveryAlerts.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  /** visitorId → when it was created; pruned past the look-back. */
  private readonly alerted = new Map<string, number>();

  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      this.sweep().catch((err) => {
        this.logger.warn(`Missed-delivery sweep failed: ${(err as Error)?.message ?? err}`);
      });
    }, SWEEP_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async sweep(now: Date = new Date()): Promise<void> {
    const from = now.getTime() - LOOKBACK_MS;
    for (const [id, createdAt] of this.alerted) {
      if (createdAt < from) this.alerted.delete(id);
    }

    const missed = await this.prisma.visitor.findMany({
      where: {
        type: VisitorType.DELIVERY,
        status: VisitorStatus.EXPECTED,
        approvalStatus: 'PENDING',
        // Logged at the gate by a guard; a resident's own expected delivery was never asked about.
        createdByStaffId: { not: null },
        createdAt: { gte: new Date(from), lte: new Date(now.getTime() - GATE_PROMPT_TTL_MS) },
      },
      orderBy: { createdAt: 'asc' },
      take: MAX_PER_SWEEP,
      select: {
        id: true,
        name: true,
        deliveryPartner: true,
        createdAt: true,
        resident: { select: { userId: true, flatId: true } },
      },
    });
    const fresh = missed.filter((v) => !this.alerted.has(v.id));
    if (fresh.length === 0) return;

    const logged = await this.prisma.notificationLog.findMany({
      where: { dedupKey: { in: fresh.map((v) => dedupKeyOf(v.id)) } },
      select: { dedupKey: true },
    });
    const done = new Set(logged.map((l) => l.dedupKey));

    for (const v of fresh) this.alerted.set(v.id, v.createdAt.getTime());
    await Promise.all(fresh.filter((v) => !done.has(dedupKeyOf(v.id))).map((v) => this.alert(v)));
  }

  private async alert(v: {
    id: string;
    name: string;
    deliveryPartner: string | null;
    createdAt: Date;
    resident: { userId: string | null; flatId: string | null } | null;
  }): Promise<void> {
    const userIds = await this.householdUserIds(v.resident);
    const partner = partnerLabel(v.deliveryPartner);
    // "Mon, 14 Dec, 3:10 pm" → "3:10 pm"
    const time = formatIstFriendly(v.createdAt).split(', ').pop();
    const notification = {
      title: partner ? `You missed a delivery from ${partner}` : 'You missed a delivery',
      body: `${v.name} came to the gate at ${time} and nobody answered. If it is still there, tap to tell the gate what to do.`,
      category: 'deliveries' as const,
      collapseKey: dedupKeyOf(v.id),
    };
    // send() never rejects; it logs its own failures.
    await Promise.allSettled(
      userIds.map((userId) =>
        this.push.send(userId, notification, { type: 'DELIVERY_MISSED', entityId: v.id }),
      ),
    );
  }

  /** The flat's approved, current members — the same people the gate asked. */
  private async householdUserIds(
    resident: { userId: string | null; flatId: string | null } | null,
  ): Promise<string[]> {
    if (!resident) return [];
    const ids = new Set<string>(resident.userId ? [resident.userId] : []);
    if (resident.flatId) {
      const members = await this.prisma.resident.findMany({
        where: { flatId: resident.flatId, deletedAt: null, user: { status: UserStatus.ACTIVE } },
        select: { userId: true },
      });
      for (const m of members) ids.add(m.userId);
    }
    return [...ids];
  }
}
