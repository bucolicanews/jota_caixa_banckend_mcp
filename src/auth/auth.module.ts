import { Module } from '@nestjs/common';
import { JwtGuard } from './jwt.guard';
import { ApiKeyGuard } from './api-key.guard';
import { CombinedAuthGuard } from './combined-auth.guard';

@Module({
  providers: [JwtGuard, ApiKeyGuard, CombinedAuthGuard],
  exports: [JwtGuard, ApiKeyGuard, CombinedAuthGuard],
})
export class AuthModule {}
