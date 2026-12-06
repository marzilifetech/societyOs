import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { AgmMeetingStatus, Prisma } from '@prisma/client';

import { VoteDto, VoteChoice, CreateResolutionDto } from './dto/agm.dto';
import { PushService } from '../../common/notification/push.service';
import { findResidentByUserId, requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AgmService {
  private readonly logger = new Logger(AgmService.name);
  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  /**
   * The society's meetings. With `userId`, each resolution also carries the
   * caller's own vote (`myVote`): without it the app offered "Vote Now"
   * forever and a second vote came back as an error.
   */
  async getMeetings(societyId: string, userId?: string) {
    const [meetings, viewer] = await Promise.all([
      this.prisma.agmMeeting.findMany({
        where: { societyId },
        include: { resolutions: true },
        orderBy: { date: 'desc' },
      }),
      userId ? findResidentByUserId(this.prisma, userId) : null,
    ]);
    return meetings.map((m) => this.decorateMeeting(m, viewer?.id));
  }

  /**
   * Create an AGM / general-body meeting.
   *
   * There was NO create endpoint at all — the admin screen POSTed
   * /agm/meetings and got a 404 back, which is the "Cannot create a meeting"
   * report. Notifying residents is part of scheduling a general-body meeting,
   * so it happens here rather than being a separate step someone must remember.
   */
  async createMeeting(
    societyId: string,
    dto: { title: string; date: string; agenda?: string[]; status?: AgmMeetingStatus },
  ) {
    const title = dto.title?.trim();
    if (!title) {
      throw new BadRequestException({
        code: 'TITLE_REQUIRED',
        message: 'Meeting title is required',
      });
    }
    const date = new Date(dto.date);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'A valid meeting date is required',
      });
    }

    const meeting = await this.prisma.agmMeeting.create({
      data: {
        societyId,
        title,
        date,
        agenda: (dto.agenda ?? []) as any,
        status: dto.status ?? AgmMeetingStatus.UPCOMING,
      },
      include: { resolutions: true },
    });

    void this.push
      ?.sendToSociety(
        societyId,
        'RESIDENT',
        {
          title: `Meeting scheduled: ${meeting.title}`,
          body: `${meeting.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} \u2014 view the agenda in the app.`,
          category: 'community',
          collapseKey: `agm:${meeting.id}`,
        },
        { type: 'AGM_MEETING_CREATED', entityId: meeting.id, meetingId: meeting.id },
      )
      .catch((e: Error) =>
        this.logger.warn(`agm meeting push failed meeting=${meeting.id}: ${e.message}`),
      );

    return this.decorateMeeting(meeting);
  }

  async updateMeeting(
    id: string,
    societyId: string,
    dto: {
      title?: string;
      date?: string;
      agenda?: string[];
      status?: AgmMeetingStatus;
      minutesUrl?: string;
    },
  ) {
    const existing = await this.prisma.agmMeeting.findFirst({ where: { id, societyId } });
    if (!existing) throw new NotFoundException('Meeting not found');

    const data: Record<string, any> = {};
    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (!title)
        throw new BadRequestException({
          code: 'TITLE_REQUIRED',
          message: 'Meeting title is required',
        });
      data.title = title;
    }
    if (dto.date !== undefined) {
      const date = new Date(dto.date);
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException({
          code: 'INVALID_DATE',
          message: 'A valid meeting date is required',
        });
      }
      data.date = date;
    }
    if (dto.agenda !== undefined) data.agenda = dto.agenda as any;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.minutesUrl !== undefined) data.minutesUrl = dto.minutesUrl || null;

    const updated = await this.prisma.agmMeeting.update({
      where: { id },
      data,
      include: { resolutions: true },
    });
    return this.decorateMeeting(updated);
  }

  /**
   * Shapes a meeting for admin/resident lists.
   *
   * `AgmResolution` has no `votingDeadline` column — `createResolution` stashes
   * it in the `votes` JSON under the reserved `__deadline` key. Surfacing it
   * here is what lets the admin screen render a deadline instead of
   * `undefined`. It also strips the raw ballot: `votes` is a map of
   * residentId -> choice, and returning it wholesale leaked every resident's
   * individual vote to any caller.
   */
  private decorateMeeting<T extends { resolutions?: any[] }>(
    meeting: T,
    viewerResidentId?: string,
  ) {
    if (!Array.isArray(meeting.resolutions)) return meeting;
    return {
      ...meeting,
      resolutions: meeting.resolutions.map((r) => this.decorateResolution(r, viewerResidentId)),
    };
  }

  private decorateResolution(resolution: any, viewerResidentId?: string) {
    const raw = (resolution?.votes as Record<string, any>) ?? {};
    const proxies: Record<string, string> = raw.__proxies ?? {};
    const counts = { FOR: 0, AGAINST: 0, ABSTAIN: 0, total: 0 };
    for (const [key, value] of Object.entries(raw)) {
      if (key === '__proxies' || key === '__deadline') continue;
      const vote = value as string;
      if (vote === 'FOR' || vote === 'AGAINST' || vote === 'ABSTAIN') {
        counts[vote] += 1;
        counts.total += 1;
      }
    }
    const { votes: _omitted, ...rest } = resolution ?? {};
    return {
      ...rest,
      votingDeadline: raw.__deadline ?? null,
      voteSummary: counts,
      // Flat counts are what the app's results bar reads.
      forCount: counts.FOR,
      againstCount: counts.AGAINST,
      abstainCount: counts.ABSTAIN,
      myVote: viewerResidentId ? ((raw[viewerResidentId] as string | undefined) ?? null) : null,
      myProxy: viewerResidentId ? (proxies[viewerResidentId] ?? null) : null,
    };
  }

  /**
   * Another society's meeting is "not found". The by-id lookups here took no
   * society, so any resident could vote on, proxy for, or read the results of
   * a meeting anywhere.
   */
  private async openResolution(where: Prisma.AgmResolutionWhereInput) {
    const resolution = await this.prisma.agmResolution.findFirst({
      where,
      include: { meeting: { select: { status: true } } },
    });
    if (!resolution) throw new NotFoundException('Resolution not found');
    if (resolution.meeting.status === AgmMeetingStatus.COMPLETED) {
      throw new BadRequestException({
        code: 'VOTING_CLOSED',
        message: 'Voting is closed for this meeting',
      });
    }
    const deadline = (resolution.votes as Record<string, unknown> | null)?.__deadline;
    if (typeof deadline === 'string' && new Date(deadline).getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'VOTING_CLOSED',
        message: 'Voting has closed for this resolution',
      });
    }
    return resolution;
  }

  /**
   * Changes a resolution's votes JSON by compare-and-set: the write only
   * lands if the votes are still what was read, else it reads again. A plain
   * read-then-write let two ballots cast at once overwrite one another.
   */
  private async changeVotes(
    where: Prisma.AgmResolutionWhereInput,
    change: (votes: Record<string, unknown>) => Record<string, unknown>,
  ) {
    // Sequential by design: each retry must read what the last write left.
    for (let attempt = 0; attempt < 5; attempt++) {
      // eslint-disable-next-line no-await-in-loop
      const resolution = await this.openResolution(where);
      const current = (resolution.votes as Record<string, unknown>) ?? {};
      const next = change({ ...current });
      // eslint-disable-next-line no-await-in-loop
      const { count } = await this.prisma.agmResolution.updateMany({
        where: { id: resolution.id, votes: { equals: current as Prisma.InputJsonObject } },
        data: { votes: next as Prisma.InputJsonObject },
      });
      if (count === 1) return { ...resolution, votes: next };
    }
    throw new ConflictException({
      code: 'VOTE_BUSY',
      message: 'Many people are voting right now. Please try again.',
    });
  }

  /** The per-meeting route: the resolution must belong to that meeting. */
  async vote(meetingId: string, userId: string, societyId: string, dto: VoteDto) {
    const inMeeting = await this.prisma.agmResolution.findFirst({
      where: { id: dto.resolutionId, meetingId, meeting: { societyId } },
      select: { id: true },
    });
    if (!inMeeting) throw new NotFoundException('Resolution not found in this meeting');
    return this.castResolutionVote(dto.resolutionId, userId, societyId, dto.vote);
  }

  /**
   * Each resolution's counts, as the admin console reads them
   * (`resolutionId`, `forCount`…). It returned the raw ballot — every
   * resident's vote — counted the stored deadline as a vote, and had no
   * `resolutionId`, so the console showed nothing.
   */
  async getResults(meetingId: string, societyId: string) {
    const meeting = await this.prisma.agmMeeting.findFirst({
      where: { id: meetingId, societyId },
      include: { resolutions: true },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting.resolutions.map((r) => ({
      resolutionId: r.id,
      ...this.decorateResolution(r),
    }));
  }

  /**
   * One meeting of the caller's society, with their own votes. It returned
   * every resident's individual vote (the raw `votes` map), counted the
   * deadline entry as a vote, 404'd for admins with no resident record and
   * answered for any society's meeting id.
   */
  async getMeetingWithMyVotes(meetingId: string, userId: string, societyId?: string) {
    const [meeting, viewer] = await Promise.all([
      this.prisma.agmMeeting.findFirst({
        where: { id: meetingId, ...(societyId ? { societyId } : {}) },
        include: { resolutions: true },
      }),
      findResidentByUserId(this.prisma, userId),
    ]);
    if (!meeting) throw new NotFoundException('Meeting not found');
    return this.decorateMeeting(meeting, viewer?.id);
  }

  async castResolutionVote(
    resolutionId: string,
    userId: string,
    societyId: string,
    vote: VoteChoice,
  ) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const updated = await this.changeVotes(
      { id: resolutionId, meeting: { societyId } },
      (votes) => {
        if (votes[resident.id]) {
          throw new ConflictException({
            code: 'ALREADY_VOTED',
            message: 'You have already voted on this resolution',
          });
        }
        return { ...votes, [resident.id]: vote };
      },
    );
    // Counts and your own vote, never the ballot itself.
    return this.decorateResolution(updated, resident.id);
  }

  async createResolution(societyId: string, dto: CreateResolutionDto) {
    const meeting = await this.prisma.agmMeeting.findUnique({ where: { id: dto.meetingId } });
    if (!meeting || meeting.societyId !== societyId) {
      throw new NotFoundException('Meeting not found');
    }
    if (meeting.status === 'COMPLETED') {
      throw new BadRequestException('Cannot add resolutions to a completed meeting');
    }

    // Schema has no votingDeadline column on AgmResolution; stash inside the
    // votes JSON under reserved key "__deadline" (mirrors "__proxies" pattern).
    return this.prisma.agmResolution.create({
      data: {
        meetingId: dto.meetingId,
        title: dto.title,
        description: dto.description ?? '',
        votes: { __deadline: dto.votingDeadline },
      },
    });
  }

  async assignProxy(
    resolutionId: string,
    userId: string,
    societyId: string,
    proxyResidentId: string,
  ) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.id === proxyResidentId) {
      throw new BadRequestException('Cannot assign yourself as proxy');
    }
    const proxyResident = await this.prisma.resident.findFirst({
      where: { id: proxyResidentId, user: { societyId } },
      select: { id: true },
    });
    if (!proxyResident) throw new NotFoundException('Proxy resident not found');

    // Proxies live in the votes JSON under the reserved key "__proxies".
    await this.changeVotes({ id: resolutionId, meeting: { societyId } }, (votes) => ({
      ...votes,
      __proxies: {
        ...((votes.__proxies as Record<string, string> | undefined) ?? {}),
        [resident.id]: proxyResidentId,
      },
    }));

    return {
      resolutionId,
      assignedBy: resident.id,
      proxyResidentId,
      message: 'Proxy assigned successfully',
    };
  }
}
