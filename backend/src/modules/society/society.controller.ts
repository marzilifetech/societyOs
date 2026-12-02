import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import {
  CreateSocietyBudgetDto,
  UpdateSocietyBudgetDto,
  BudgetQueryDto,
  CreateBylawDto,
  UpdateBylawDto,
} from './dto/society.dto';
import { SocietyService } from './society.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('society')
@Controller('societies')
export class SocietyController {
  constructor(private societyService: SocietyService) {}

  @Get()
  findAll() {
    return this.societyService.findAll();
  }

  // NOTE: static-segment GET routes (`budget`, `bylaws`) MUST be declared
  // before the dynamic `@Get(':id')` below. NestJS/Express match in
  // declaration order, so a `:id` route placed first would capture
  // `/societies/budget` and `/societies/bylaws` (resolving them as
  // findOne('budget') → 404 and bypassing their auth guards).

  // ─── Budget ───────────────────────────────────────────────────────────────

  @Get('budget')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.RESIDENT)
  getBudget(@SocietyId() societyId: string, @Query() query: BudgetQueryDto) {
    return this.societyService.getBudget(societyId, query.year, query.month);
  }

  /** Every published budget, newest first — backs the Budget History tab. */
  @Get('budget/history')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.RESIDENT)
  listBudgets(@SocietyId() societyId: string) {
    return this.societyService.listBudgets(societyId);
  }

  @Post('budget')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createBudget(@SocietyId() societyId: string, @Body() dto: CreateSocietyBudgetDto) {
    return this.societyService.createBudget(societyId, dto);
  }

  @Patch('budget/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateBudget(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() dto: UpdateSocietyBudgetDto,
  ) {
    return this.societyService.updateBudget(id, societyId, dto);
  }

  // ─── Bylaws ───────────────────────────────────────────────────────────────

  @Get('bylaws')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.RESIDENT)
  getBylaws(@SocietyId() societyId: string) {
    return this.societyService.getBylaws(societyId);
  }

  @Post('bylaws')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createBylaw(@SocietyId() societyId: string, @Body() dto: CreateBylawDto) {
    return this.societyService.createBylaw(societyId, dto);
  }

  @Patch('bylaws/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateBylaw(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() dto: UpdateBylawDto,
  ) {
    return this.societyService.updateBylaw(societyId, id, dto);
  }

  @Delete('bylaws/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  deleteBylaw(@Param('id') id: string, @SocietyId() societyId: string) {
    return this.societyService.deleteBylaw(societyId, id);
  }

  // ─── Dynamic `:id` routes (declared LAST so they don't shadow the static
  //     `budget`/`bylaws` segments above) ──────────────────────────────────

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.societyService.findOne(id);
  }

  @Get(':id/flats')
  getFlats(@Param('id') id: string) {
    return this.societyService.getFlats(id);
  }
}
