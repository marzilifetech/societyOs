import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** POST /staff/community/recognition: kudos for a colleague, on the board. */
export class SendKudosDto {
  @ApiProperty({ description: 'The colleague (StaffMember id), in the same society' })
  @IsUUID('loose' as any)
  staffId!: string;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  message!: string;
}
