import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtGuard } from './jwt.guard';
import { ApiKeyGuard } from './api-key.guard';

@Injectable()
export class CombinedAuthGuard implements CanActivate {
  constructor(
    private jwtGuard: JwtGuard,
    private apiKeyGuard: ApiKeyGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const hasBearer = !!request.headers['authorization']?.startsWith('Bearer ');
    const hasApiKey = !!request.headers['x-api-key'];

    if (!hasBearer && !hasApiKey) {
      throw new UnauthorizedException('Autenticação necessária: Bearer token ou x-api-key');
    }

    if (hasApiKey) return this.apiKeyGuard.canActivate(context);
    return this.jwtGuard.canActivate(context);
  }
}
