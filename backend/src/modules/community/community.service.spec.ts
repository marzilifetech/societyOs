import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CommunityPostStatus, UserRole } from '@prisma/client';

import { CommunityService } from './community.service';
import { PushService } from '../../common/notification/push.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPrisma: Record<string, any> = {
  communityPost: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  postComment: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  resident: { findUnique: jest.fn() },
};

const mockPush = {
  send: jest.fn().mockResolvedValue({ ok: true }),
  sendToSociety: jest.fn().mockResolvedValue({ sent: 0, failed: 0, cleaned: 0 }),
};

describe('CommunityService', () => {
  let service: CommunityService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunityService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PushService, useValue: mockPush },
      ],
    }).compile();
    service = module.get<CommunityService>(CommunityService);
    jest.clearAllMocks();
  });

  describe('deletePost', () => {
    it('lets an ADMIN remove a post WITHOUT requiring a resident record', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({ id: 'p1', residentId: 'r-other' });
      mockPrisma.communityPost.update.mockResolvedValue({
        id: 'p1',
        status: CommunityPostStatus.REMOVED,
      });

      await service.deletePost('p1', 'admin-user', UserRole.ADMIN, 'soc-1');

      // The bug this guards: admins have no resident row, so resident lookup
      // must never be reached on the admin path.
      expect(mockPrisma.resident.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.communityPost.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { status: CommunityPostStatus.REMOVED },
      });
    });

    it('lets a SUPER_ADMIN remove a post without a resident record', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({ id: 'p1', residentId: 'r-other' });
      mockPrisma.communityPost.update.mockResolvedValue({ id: 'p1' });

      await service.deletePost('p1', 'super-user', UserRole.SUPER_ADMIN, 'soc-1');

      expect(mockPrisma.resident.findUnique).not.toHaveBeenCalled();
    });

    it('lets the owning resident delete their own post', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({ id: 'p1', residentId: 'r1' });
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r1' });
      mockPrisma.communityPost.update.mockResolvedValue({ id: 'p1' });

      await service.deletePost('p1', 'res-user', UserRole.RESIDENT, 'soc-1');

      expect(mockPrisma.communityPost.update).toHaveBeenCalled();
    });

    it('forbids a non-owner resident from deleting', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({ id: 'p1', residentId: 'r-other' });
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r1' });

      await expect(
        service.deletePost('p1', 'res-user', UserRole.RESIDENT, 'soc-1'),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.communityPost.update).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the post does not exist', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue(null);
      await expect(service.deletePost('missing', 'admin', UserRole.ADMIN, 'soc-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('addComment', () => {
    it('notifies the post owner with a COMMUNITY_COMMENT push', async () => {
      // actor resident (resolved via requireResidentByUserId)
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r-actor', user: { name: 'Bob' } });
      mockPrisma.communityPost.findFirst.mockResolvedValue({
        id: 'p1',
        resident: { id: 'r-owner', userId: 'owner-user' },
      });
      mockPrisma.postComment.create.mockResolvedValue({
        id: 'c1',
        resident: { user: { name: 'Bob' } },
      });

      await service.addComment('p1', 'actor-user', { content: 'hi' } as any, 'soc-1');
      await new Promise((r) => setImmediate(r));

      expect(mockPush.send).toHaveBeenCalledWith(
        'owner-user',
        expect.objectContaining({ category: 'community' }),
        expect.objectContaining({ type: 'COMMUNITY_COMMENT' }),
      );
    });

    it('does NOT notify when the commenter is the post owner', async () => {
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r-owner', user: { name: 'Owner' } });
      mockPrisma.communityPost.findFirst.mockResolvedValue({
        id: 'p1',
        resident: { id: 'r-owner', userId: 'owner-user' },
      });
      mockPrisma.postComment.create.mockResolvedValue({
        id: 'c1',
        resident: { user: { name: 'Owner' } },
      });

      await service.addComment('p1', 'owner-user', { content: 'hi' } as any, 'soc-1');
      await new Promise((r) => setImmediate(r));

      expect(mockPush.send).not.toHaveBeenCalled();
    });
  });

  /**
   * findUnique / update by id are not tenant-scoped by the Prisma extension,
   * so a post id from another society used to work for all of these: a
   * reaction, a push naming the actor to that society's author, a comment in
   * their thread, and an admin removing their post.
   */
  describe('a post from another society', () => {
    const OTHER = {
      id: 'p9',
      societyId: 'soc-2',
      residentId: 'r-other',
      reactions: 3,
      resident: { id: 'r-other', userId: 'other-user', user: { name: 'Other' } },
    };
    beforeEach(() => {
      // A database that behaves like the real one: findUnique finds the post
      // by id alone; findFirst honours the society in its where clause.
      mockPrisma.communityPost.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve(where.id === OTHER.id ? OTHER : null),
      );
      mockPrisma.communityPost.findFirst.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.id === OTHER.id && (!where.societyId || where.societyId === OTHER.societyId)
            ? OTHER
            : null,
        ),
      );
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r1', user: { name: 'Bob' } });
    });

    it('cannot be reacted to', async () => {
      await expect(service.reactToPost('p9', 'soc-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(mockPrisma.communityPost.update).not.toHaveBeenCalled();
    });

    it('cannot be liked, and its author is not pushed', async () => {
      await expect(service.toggleLike('p9', 'u1', 'soc-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(mockPrisma.communityPost.update).not.toHaveBeenCalled();
      expect(mockPush.send).not.toHaveBeenCalled();
    });

    it('cannot be commented on', async () => {
      await expect(
        service.addComment('p9', 'u1', { content: 'hi' } as any, 'soc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mockPrisma.postComment.create).not.toHaveBeenCalled();
    });

    it('cannot be removed by another society’s admin', async () => {
      await expect(
        service.deletePost('p9', 'admin-user', UserRole.ADMIN, 'soc-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mockPrisma.communityPost.update).not.toHaveBeenCalled();
    });

    it('in its own society, is reacted to as before', async () => {
      mockPrisma.communityPost.update.mockResolvedValue({ ...OTHER, reactions: 4 });
      await service.reactToPost('p9', 'soc-2');
      expect(mockPrisma.communityPost.update).toHaveBeenCalledWith({
        where: { id: 'p9' },
        data: { reactions: { increment: 1 } },
      });
    });
  });

  describe('pinPost', () => {
    it('pins a post that belongs to the society', async () => {
      mockPrisma.communityPost.findUnique.mockResolvedValue({ id: 'p1', societyId: 'soc-1' });
      mockPrisma.communityPost.update.mockResolvedValue({ id: 'p1', isPinned: true });

      await service.pinPost('p1', 'soc-1', true);

      expect(mockPrisma.communityPost.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { isPinned: true },
      });
    });

    it('rejects pinning a post from another society', async () => {
      mockPrisma.communityPost.findUnique.mockResolvedValue({ id: 'p1', societyId: 'soc-other' });

      await expect(service.pinPost('p1', 'soc-1', true)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.communityPost.update).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the post does not exist', async () => {
      mockPrisma.communityPost.findUnique.mockResolvedValue(null);
      await expect(service.pinPost('missing', 'soc-1', true)).rejects.toThrow(NotFoundException);
    });
  });
  describe('getPost', () => {
    const author = { id: 'r1', user: { name: 'Asha' }, flat: { block: 'A', number: '101' } };

    it('names nobody on an anonymous post, but tells the author it is theirs', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({
        id: 'p1',
        residentId: 'r1',
        isAnonymous: true,
        resident: author,
        _count: { comments: 0 },
      });
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r1' });

      const post = await service.getPost('p1', 'soc-1', 'u1');

      expect(post).toMatchObject({ resident: null, residentId: null, isMine: true });
      expect(mockPrisma.communityPost.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'p1', societyId: 'soc-1' } }),
      );
    });

    it('shows only name and flat of a named author', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue({
        id: 'p1',
        residentId: 'r1',
        isAnonymous: false,
        resident: author,
        _count: { comments: 0 },
      });
      mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r2' });

      const post: any = await service.getPost('p1', 'soc-1', 'u2');

      expect(post.resident).toEqual({ ...author, flatNumber: 'A-101' });
      expect(post.isMine).toBe(false);
      const { include } = mockPrisma.communityPost.findFirst.mock.calls[0][0];
      expect(Object.keys(include.resident.select).sort()).toEqual(['flat', 'id', 'user']);
    });

    it('does not return a post from another society', async () => {
      mockPrisma.communityPost.findFirst.mockResolvedValue(null);
      await expect(service.getPost('p1', 'soc-2', 'u1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
