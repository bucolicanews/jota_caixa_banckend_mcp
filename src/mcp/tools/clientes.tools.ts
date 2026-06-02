import { SupabaseClient } from '@supabase/supabase-js';
import { Tool } from '@modelcontextprotocol/sdk/types.js';

export const clientesToolDefinitions: Tool[] = [
  {
    name: 'listar_clientes',
    description: 'Lista empresas-cliente do contador com status de aprovação.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        aprovado: { type: 'boolean' },
      },
      required: ['admin_id'],
    },
  },
  {
    name: 'buscar_cliente',
    description: 'Detalhes de um cliente específico com resumo financeiro.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        cliente_id: { type: 'string' },
      },
      required: ['admin_id', 'cliente_id'],
    },
  },
  {
    name: 'listar_clientes_inadimplentes',
    description: 'Lista clientes com parcelas vencidas e valor total em aberto.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
      },
      required: ['admin_id'],
    },
  },
];

export async function executarClientesTool(
  nome: string,
  args: Record<string, any>,
  supabase: SupabaseClient,
) {
  switch (nome) {
    case 'listar_clientes':
      return listarClientes(args, supabase);
    case 'buscar_cliente':
      return buscarCliente(args, supabase);
    case 'listar_clientes_inadimplentes':
      return listarClientesInadimplentes(args, supabase);
    default:
      return null;
  }
}

async function listarClientes(args: any, supabase: SupabaseClient) {
  let query = supabase
    .from('tbl_clientes')
    .select('id, nome, email, aprovado, tipo_cliente, plano_id, data_fim_acesso, criado_em')
    .eq('admin_id', args.admin_id)
    .order('nome');

  if (args.aprovado !== undefined) query = query.eq('aprovado', args.aprovado);

  const { data, error } = await query;
  if (error) throw error;
  return { clientes: data, total: data?.length ?? 0 };
}

async function buscarCliente(args: any, supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('tbl_clientes')
    .select('*')
    .eq('id', args.cliente_id)
    .eq('admin_id', args.admin_id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return { erro: 'Cliente não encontrado' };

  const [cr, cp] = await Promise.all([
    supabase
      .from('admin_parcelas_receber')
      .select('valor, status')
      .eq('admin_id', args.admin_id)
      .eq('cliente_id', args.cliente_id),
    supabase
      .from('admin_parcelas_pagar')
      .select('valor, status')
      .eq('admin_id', args.admin_id),
  ]);

  const somarStatus = (rows: any[], s: string) =>
    (rows ?? []).filter((r) => r.status === s).reduce((acc, r) => acc + (r.valor ?? 0), 0);

  return {
    cliente: data,
    financeiro: {
      a_receber_pendente: somarStatus(cr.data ?? [], 'pendente'),
      a_receber_vencido: somarStatus(cr.data ?? [], 'vencido'),
      a_receber_pago: somarStatus(cr.data ?? [], 'pago'),
    },
  };
}

async function listarClientesInadimplentes(args: any, supabase: SupabaseClient) {
  const hoje = new Date().toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('admin_parcelas_receber')
    .select('cliente_id, valor, data_vencimento, status')
    .eq('admin_id', args.admin_id)
    .eq('status', 'pendente')
    .lt('data_vencimento', hoje);

  if (error) throw error;

  const agrupado: Record<string, { total: number; parcelas: number }> = {};
  for (const p of data ?? []) {
    const id = p.cliente_id;
    if (!id) continue;
    agrupado[id] ??= { total: 0, parcelas: 0 };
    agrupado[id].total += p.valor ?? 0;
    agrupado[id].parcelas++;
  }

  return {
    inadimplentes: Object.entries(agrupado).map(([cliente_id, info]) => ({
      cliente_id,
      ...info,
    })),
    total_clientes: Object.keys(agrupado).length,
    total_valor: Object.values(agrupado).reduce((s, v) => s + v.total, 0),
  };
}
