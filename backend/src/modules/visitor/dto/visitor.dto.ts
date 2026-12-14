import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsBoolean,
  IsArray,
  IsIn,
} from 'class-validator';

import { GATE_ENTRY_KINDS, type GateEntryKind } from '../gate-entry-kind';

export class CreateVisitorDto {
  // Trimmed first, so a name of only spaces is refused too: a blank name made
  // a nameless gate pass.
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  purpose?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vehicleNo?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  validFrom?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  validUntil?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  photoUrl?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isRecurring?: boolean;

  /**
   * Array of day abbreviations: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'
   * Only used when isRecurring is true.
   */
  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  recurringDays?: string[];

  /** ISO date string. Recurring passes will not be regenerated after this date. */
  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  recurringUntil?: string;
}

export class CheckInVisitorDto {
  @ApiProperty()
  @IsString()
  qrToken: string;

  /**
   * The guard's call at the gate. Optional — absent means ALLOW. Staff app
   * builds up to 1.0.5 always send it, and with `forbidNonWhitelisted` an
   * undeclared field rejected EVERY QR check-in with a 400.
   */
  @ApiPropertyOptional({ enum: ['ALLOW', 'DENY'] })
  @IsOptional()
  @IsIn(['ALLOW', 'DENY'])
  decision?: 'ALLOW' | 'DENY';
}

export class VisitorDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT', 'LEAVE_AT_SECURITY'] })
  @IsIn(['APPROVE', 'REJECT', 'LEAVE_AT_SECURITY'])
  action: 'APPROVE' | 'REJECT' | 'LEAVE_AT_SECURITY';
}

/**
 * Guard-created walk-in visitor: target resident is known (flat lookup at the
 * gate), but the resident has NOT pre-approved. Backend creates a PENDING row
 * and fires an actionable push to the resident (Approve/Reject from lockscreen).
 *
 * `type` selects between Guest (2-button push) and Delivery (3-button push,
 * full-screen modal on the resident app when foreground). `deliveryPartner`
 * is required when type=DELIVERY and validated against the canonical India
 * courier list maintained server-side in visitor.service.ts.
 */
export class CreateAtGateVisitorDto {
  @ApiProperty({ description: 'Resident.id who the visitor is here to see.' })
  @IsString()
  residentId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  purpose?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vehicleNo?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  photoUrl?: string;

  @ApiPropertyOptional({ enum: ['GUEST', 'DELIVERY'], default: 'GUEST' })
  @IsOptional()
  @IsIn(['GUEST', 'DELIVERY'])
  type?: 'GUEST' | 'DELIVERY';

  /**
   * Free-form courier name. Validated server-side: either matches one of
   * the canonical DELIVERY_PARTNERS, or starts with `'Other: '`. Required
   * when type=DELIVERY (server returns 400 otherwise).
   */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  deliveryPartner?: string;

  /**
   * A cab, a service visit or daily help. Stored as a GUEST whose purpose
   * leads with the kind, so `purpose` carries the company, trade or role
   * ("Uber" → "Cab · Uber"). Refused together with type=DELIVERY.
   */
  @ApiPropertyOptional({ enum: GATE_ENTRY_KINDS })
  @IsOptional()
  @IsIn(GATE_ENTRY_KINDS)
  entryKind?: GateEntryKind;
}
