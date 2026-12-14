import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsString,
  Matches,
} from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty()
  @IsString()
  doctorId: string;

  @ApiProperty({ example: '2025-06-15' })
  @IsDateString()
  date: string;

  @ApiProperty({ example: '09:00' })
  @IsString()
  timeSlot: string;
}

export class CancelAppointmentDto {
  @ApiProperty()
  @IsString()
  reason: string;
}

/** The weekday names the booking flow and the admin console read. */
export const DOCTOR_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/**
 * A doctor's own weekly schedule (POST /medical/doctor/slots). Was an
 * inline body type, so anything — "Funday", "9am" — reached the schedule
 * the resident booking flow reads.
 */
export class SetDoctorSlotsDto {
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsIn(DOCTOR_DAYS, { each: true })
  availableDays!: string[];

  @IsArray()
  @ArrayMaxSize(48)
  @ArrayUnique()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true })
  timeSlots!: string[];
}
