import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDateString,
  IsNumber,
  IsInt,
  Min,
  Max,
  MaxLength,
  MinLength,
  IsBoolean,
  IsObject,
  IsIn,
} from 'class-validator';

export enum LeaveType {
  CASUAL = 'CASUAL',
  MEDICAL = 'MEDICAL',
  PRIVILEGE = 'PRIVILEGE',
  SICK = 'SICK',
  ANNUAL = 'ANNUAL',
  EMERGENCY = 'EMERGENCY',
}

export enum LeaveStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/**
 * Apply for leave.
 *
 * The staff app posts `{ leaveType, fromDate, toDate, reason }` — it copied the
 * shape of the ADMIN leave-list RESPONSE, which renames these fields. This DTO
 * only declared `{ type, startDate, endDate }`, and the global ValidationPipe
 * runs with `forbidNonWhitelisted: true`, so every submission was rejected with
 * `400 property leaveType should not exist`: the "Submit request is not
 * functional" report.
 *
 * Both spellings are accepted. Doing this server-side matters because app
 * builds already in users' hands cannot be force-updated — they start working
 * the moment this ships. `resolveLeaveFields` picks the canonical values.
 */
export class CreateLeaveRequestDto {
  @ApiPropertyOptional({ enum: LeaveType, description: 'Alias of `leaveType`.' })
  @IsOptional()
  @IsEnum(LeaveType)
  type?: LeaveType;

  @ApiPropertyOptional({ enum: LeaveType, description: 'Alias of `type`.' })
  @IsOptional()
  @IsEnum(LeaveType)
  leaveType?: LeaveType;

  @ApiPropertyOptional({ description: 'Alias of `fromDate`.' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Alias of `startDate`.' })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({ description: 'Alias of `toDate`.' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Alias of `endDate`.' })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

/** Collapses the accepted aliases into the canonical leave fields. */
export function resolveLeaveFields(dto: CreateLeaveRequestDto): {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
} {
  const type = dto.type ?? dto.leaveType;
  const startDate = dto.startDate ?? dto.fromDate;
  const endDate = dto.endDate ?? dto.toDate;
  const missing: string[] = [];
  if (!type) missing.push('type');
  if (!startDate) missing.push('startDate');
  if (!endDate) missing.push('endDate');
  if (missing.length) {
    throw new BadRequestException({
      code: 'LEAVE_FIELDS_MISSING',
      message: `Missing required leave field(s): ${missing.join(', ')}`,
    });
  }
  return { type: type as LeaveType, startDate: startDate!, endDate: endDate!, reason: dto.reason };
}

export class UpdateLeaveStatusDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsEnum(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminNote?: string;
}

export class AttendanceQueryDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  year: number;
}

export class CheckInDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lng?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  photoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  biometricVerified?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceId?: string;
}

export class CheckOutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lng?: number;
}

/** Why the staff member left before their shift ended, for their supervisor. */
export class EarlyReasonDto {
  @ApiProperty({ minLength: 5, maxLength: 300 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class LateReasonDto {
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MaxLength(500)
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  voiceUrl?: string;
}

export class ShiftRangeDto {
  @ApiPropertyOptional({ enum: ['today', 'week', 'upcoming'] })
  @IsOptional()
  @IsEnum(['today', 'week', 'upcoming'])
  range?: 'today' | 'week' | 'upcoming';
}

export class HolidayQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number;
}

export class CreateHolidayDto {
  @ApiProperty()
  @IsDateString()
  date: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isOptional?: boolean;
}

export class TaskHistoryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  pageSize?: number;
}

export class FlagReviewDto {
  @ApiProperty()
  @IsString()
  reason: string;
}

export class EmergencyContactDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  relation?: string;
}

/**
 * Request an upload slot for a staff document (ID proof, certificate, contract).
 *
 * `fileName` was not declared here, but the app has always sent it — and the
 * global ValidationPipe runs with `forbidNonWhitelisted: true`, so every
 * document upload was rejected at the first step with
 * `400 property fileName should not exist`. Staff could not upload a document
 * at all.
 */
export class DocumentUploadDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contentType?: string;

  @ApiPropertyOptional({ description: 'Original file name, kept for display' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}

export enum LeaderboardPeriod {
  WEEK = 'WEEK',
  MONTH = 'MONTH',
  QUARTER = 'QUARTER',
}

export class LeaderboardQueryDto {
  @ApiPropertyOptional({ enum: LeaderboardPeriod, default: LeaderboardPeriod.MONTH })
  @IsOptional()
  @IsEnum(LeaderboardPeriod)
  period?: LeaderboardPeriod;
}

/** The guard's gate log views (GET /staff/visitors?view=). */
export const GATE_VISITOR_VIEWS = ['inside', 'today', 'expected'] as const;
export type GateVisitorView = (typeof GATE_VISITOR_VIEWS)[number];

export class GateVisitorsQueryDto {
  @ApiPropertyOptional({
    enum: GATE_VISITOR_VIEWS,
    description:
      'inside = checked in, not out (any day); today = arrived since IST midnight; expected = passes valid today, not yet used',
  })
  @IsOptional()
  @IsIn(GATE_VISITOR_VIEWS)
  view?: GateVisitorView;

  @ApiPropertyOptional({ description: 'Filter by approval status, e.g. PENDING' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  approvalStatus?: string;
}

/** GET /staff/daily-help: a name, or a flat as the guard types it ("B-204"). */
export class DailyHelpQueryDto {
  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(40)
  search?: string;
}
