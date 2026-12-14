import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** A parcel a guard logs at the gate. The photo is required: Package.photoUrl is. */
export class LogPackageDto {
  @ApiProperty({ description: 'Resident.id the parcel is for.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  residentId!: string;

  @ApiProperty({ example: 'Amazon', maxLength: 80 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  courierName!: string;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  trackingNumber?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiProperty({ description: 'The /media upload of the parcel photo.' })
  @IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] })
  @MaxLength(2048)
  photoUrl!: string;
}

export const PACKAGE_STATUSES = ['PENDING', 'COLLECTED'] as const;
export type PackageStatusFilter = (typeof PACKAGE_STATUSES)[number];

/** GET /packages: the page the admin console and the guard's list ask for. */
export class PackageListQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: PACKAGE_STATUSES, description: 'Leave out for every parcel.' })
  @IsOptional()
  @IsIn(PACKAGE_STATUSES)
  status?: PackageStatusFilter;
}
