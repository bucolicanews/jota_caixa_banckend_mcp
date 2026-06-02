import { Injectable } from '@nestjs/common';
import { randomBytes, createHash } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class ApiKeysService {
  constructor(private supabase: SupabaseService) {}

  async criar(adminId: string, nome: string, criadoPor: string) {
    const rawKey = `jcmcp_${randomBytes(32).toString('hex')}`;
    const keyHash = createHash('sha256').update(rawKey).digest('hex');

    const { data, error } = await this.supabase.client
      .from('api_keys')
      .insert({ admin_id: adminId, nome, key_hash: keyHash, criado_por: criadoPor })
      .select('id, nome, criado_em')
      .single();

    if (error) throw error;

    // rawKey mostrado UMA VEZ — não fica armazenado
    return { ...data, key: rawKey };
  }

  async listar(adminId: string) {
    const { data, error } = await this.supabase.client
      .from('api_keys')
      .select('id, nome, ativo, ultimo_uso, criado_em')
      .eq('admin_id', adminId)
      .order('criado_em', { ascending: false });

    if (error) throw error;
    return data;
  }

  async revogar(id: string, adminId: string) {
    const { error } = await this.supabase.client
      .from('api_keys')
      .update({ ativo: false })
      .eq('id', id)
      .eq('admin_id', adminId);

    if (error) throw error;
    return { revogada: true };
  }
}
