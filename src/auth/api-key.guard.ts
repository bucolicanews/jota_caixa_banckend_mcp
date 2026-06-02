import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private supabase: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const rawKey = request.headers['x-api-key'] as string | undefined;

    if (!rawKey) return false;

    const keyHash = createHash('sha256').update(rawKey).digest('hex');

    const { data, error } = await this.supabase.client
      .from('api_keys')
      .select('id, admin_id, ativo')
      .eq('key_hash', keyHash)
      .eq('ativo', true)
      .maybeSingle();

    if (error || !data) throw new UnauthorizedException('API Key inválida');

    // Atualiza ultimo_uso sem await — fire and forget
    void this.supabase.client
      .from('api_keys')
      .update({ ultimo_uso: new Date().toISOString() })
      .eq('id', data.id);

    request.adminId = data.admin_id;
    request.authType = 'api-key';
    return true;
  }
}
