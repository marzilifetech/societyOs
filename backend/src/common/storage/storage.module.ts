import { Global, Module } from '@nestjs/common';

import { MarziMediaSigner } from './marzi-media-signer.service';
import { S3Service } from './s3.service';

@Global()
@Module({
  providers: [S3Service, MarziMediaSigner],
  exports: [S3Service, MarziMediaSigner],
})
export class StorageModule {}
