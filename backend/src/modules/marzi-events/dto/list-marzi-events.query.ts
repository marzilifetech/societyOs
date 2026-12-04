import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** GET /marzi-events — a page of upcoming Marzi events, optionally in one city. */
export class ListMarziEventsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  page?: number;

  /** Marzi's own city name, as the events carry it ("Bangalore", "Mumbai"). */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  city?: string;
}
