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
    case 'listar_clientes': return listarClientes(args, supabase);
    case 'buscar_cliente': return buscarCliente(args, supabase);
    case 'listar_clientes_inadimplentes': return listarClientesInadimplentes(args, supabase);
    default: return null;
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
    .select('id, nome, email, aprovado, tipo_cliente, plano_id, data_fim_acesso, criado_em, telefone, cidade, estado')
    .eq('id', args.cliente_id)
    .eq('admin_id', args.admin_id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return { erro: 'Cliente não encontrado' };

  // Busca CR via admin_contas_receber (que tem cliente_id)
  const { data: contasReceber } = await supabase
    .from('admin_contas_receber')
    .select('id, valor_total, status')
    .eq('admin_id', args.admin_id)
    .eq('cliente_id', args.cliente_id);

  const somarStatus = (rows: any[], s: string) =>
    (rows ?? []).filter((r) => r.status === s).reduce((acc, r) => acc + (r.valor_total ?? 0), 0);

  return {
    cliente: data,
    financeiro: {
      contas_receber_pendente: somarStatus(contasReceber ?? [], 'pendente'),
      contas_receber_pago: somarStatus(contasReceber ?? [], 'pago'),
      contas_receber_vencido: somarStatus(contasReceber ?? [], 'vencido'),
      total_contas: contasReceber?.length ?? 0,
    },
  };
}

async function listarClientesInadimplentes(args: any, supabase: SupabaseClient) {
  const hoje = new Date().toISOString().split('T')[0];

  // Busca contas vencidas por cliente via admin_contas_receber
  const { data, error } = await supabase
    .from('admin_contas_receber')
    .select('cliente_id, valor_total, data_vencimento, status')
    .eq('admin_id', args.admin_id)
    .eq('status', 'pendente')
    .lt('data_vencimento', hoje);

  if (error) throw error;

  const agrupado: Record<string, { total: number; contas: number }> = {};
  for (const c of data ?? []) {
    const id = c.cliente_id;
    if (!id) continue;
    agrupado[id] ??= { total: 0, contas: 0 };
    agrupado[id].total += c.valor_total ?? 0;
    agrupado[id].contas++;
  }

  return {
    inadimplentes: Object.entries(agrupado).map(([cliente_id, info]) => ({ cliente_id, ...info })),
    total_clientes: Object.keys(agrupado).length,
    total_valor: Object.values(agrupado).reduce((s, v) => s + v.total, 0),
  };
}
