import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { S3Service } from '../../common/storage/s3.service';


// TODO(security): `Roles` and `UserRole` are imported and never used, and there
// is no @Roles() on the class or the handler. RolesGuard with no @Roles metadata
// passes every authenticated caller through, so POST /v1/upload/presign is open
// to any logged-in user including residents — and `folder` arrives through an
// inline @Body() the global ValidationPipe cannot validate, so the caller
// controls the S3 key prefix `uploads/${folder}` outright. The unused imports
// are left in place deliberately: they are the evidence that a role restriction
// was intended here. Needs a decision, not a lint fix.
@ApiTags('upload')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('upload')
export class UploadController {
  constructor(private s3: S3Service) {}

  @Post('presign')
  async getPresignedUpload(
    @Body() body: { contentType: string; folder: string },
  ) {
    const { contentType, folder } = body;
    const result = await this.s3.getPresignedUploadUrl(`uploads/${folder}`, contentType);
    return {
      url: result.uploadUrl,
      key: result.key,
      publicUrl: result.publicUrl,
    };
  }
}