import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus, SocietyStatus, UserRole } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuthRedis } from '../redis.client';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private prisma: PrismaService,
    private redis: AuthRedis,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get('JWT_SECRET'),
      // Allow tiny clock skew (60s) — outside this window we surface TOKEN_SKEW.
      clockTolerance: 60,
    });
  }

  async validate(payload: JwtPayload & { jti?: string }) {
    if (payload.jti) {
      const denied = await this.redis.get(`denylist:${payload.jti}`);
      if (denied) {
        throw new UnauthorizedException({ code: 'TOKEN_REVOKED' });
      }
    }
    // External Marzi backend issues `tid` (tenant UUID); map to societyId.
    // Locally-issued tokens already carry societyId — leave them untouched.
    if (!payload.societyId && payload.tid) {
      payload.societyId = payload.tid;
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        society: { select: { id: true, status: true } },
        // Whether they occupy a flat, independent of User.role. See the
        // `isResident` note below.
        resident: { select: { id: true, deletedAt: true } },
      },
    });
    if (!user) {
      // TODO (Phase 2): when payload has external claims (tid/tenant_name),
      // sync from external `/v1/users/me` and create local mirror. For now
      // require provisioning to have happened upstream.
      throw new UnauthorizedException({ code: 'USER_REVOKED' });
    }
    // Deactivated (INACTIVE: dismissed staff, moved-out residents, archived
    // societies) is as final as SUSPENDED. Only SUSPENDED was checked, so a
    // deactivated guard kept full API access — gate, visitor and resident data
    // included — until their 7-day access token happened to expire.
    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.INACTIVE) {
      throw new UnauthorizedException({ code: 'USER_REVOKED' });
    }
    // FK-orphan defence: a stale token may reference a deleted/missing society.
    // Mirrors the null-society guard in AuthService.refreshToken — surface
    // USER_REVOKED so the client can re-auth cleanly instead of throwing
    // "Cannot read properties of undefined".
    if (!user.society) {
      throw new UnauthorizedException({ code: 'USER_REVOKED' });
    }
    // Society lifecycle gate: SUSPENDED/ARCHIVED home society = no further access.
    // SUPER_ADMIN is exempted only because their home society is the Platform
    // society which is enforced to be ACTIVE — they never get here otherwise.
    if (user.role !== UserRole.SUPER_ADMIN && user.society.status !== SocietyStatus.ACTIVE) {
      const code =
        user.society.status === SocietyStatus.SUSPENDED ? 'SOCIETY_SUSPENDED' : 'SOCIETY_ARCHIVED';
      throw new UnauthorizedException({ code });
    }
    // Authorise against the CURRENT database role, not the one minted into the
    // token at login.
    //
    // This previously returned `payload` unchanged, so `RolesGuard` compared
    // required roles against a claim that could be arbitrarily stale. Promoting
    // a user (e.g. RESIDENT → STAFF when someone becomes a security guard) had
    // NO effect until their access token happened to rotate: every /staff/*
    // route kept returning 403 "Forbidden resource" while the database clearly
    // said STAFF. A valid token never triggers a refresh, so for the user this
    // looked permanent — reproduced against +91******3339 on society-dev.
    //
    // The same staleness cuts the other way and is the more serious half:
    // DEMOTING a user, or narrowing `managedBlocks`, left their existing token
    // holding the elevated role until it expired. Reading the row we have
    // already fetched closes both directions at zero extra cost.
    // Living in a flat is a FACT, not a slot in a single-valued enum.
    //
    // User.role holds exactly one value, so promoting a resident to admin
    // overwrote RESIDENT with ADMIN and silently revoked their access to all
    // 117 @Roles(UserRole.RESIDENT) routes — they could no longer open their
    // own home screen, raise a complaint, or pre-approve a visitor. Committee
    // members are almost always residents too, so this hit precisely the
    // people most likely to be made admins.
    //
    // Deriving it from the Resident row instead means the two capabilities
    // stop competing for one field. This is a narrow widening: it admits ONLY
    // users who genuinely occupy a flat, so an admin who is not a resident is
    // still refused, exactly as before. Excludes soft-deleted rows — a
    // moved-out resident is not a current one.
    const isResident = !!user.resident && !user.resident.deletedAt;

    return {
      ...payload,
      role: user.role,
      isResident,
      societyId: user.societyId ?? payload.societyId,
      managedBlocks: (user as any).managedBlocks ?? (payload as any).managedBlocks ?? [],
    };
  }
}
