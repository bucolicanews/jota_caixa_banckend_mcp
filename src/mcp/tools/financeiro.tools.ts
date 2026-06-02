import { SupabaseClient } from '@supabase/supabase-js';
import { Tool } from '@modelcontextprotocol/sdk/types.js';

export const financeiroToolDefinitions: Tool[] = [
  {
    name: 'listar_contas_receber',
    description: 'Lista contas a receber com parcelas. Filtra por status e/ou período.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string', description: 'ID do admin/contador' },
        status: { type: 'string', enum: ['pendente', 'pago', 'vencido', 'cancelado'] },
        mes: { type: 'number' },
        ano: { type: 'number' },
      },
      required: ['admin_id'],
    },
  },
  {
    name: 'listar_contas_pagar',
    description: 'Lista contas a pagar com parcelas. Filtra por status e/ou período.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        status: { type: 'string', enum: ['pendente', 'pago', 'vencido', 'cancelado'] },
        mes: { type: 'number' },
        ano: { type: 'number' },
      },
      required: ['admin_id'],
    },
  },
  {
    name: 'buscar_resumo_financeiro',
    description: 'Resumo financeiro do mês: total a receber, a pagar, vencidos e saldo.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        mes: { type: 'number' },
        ano: { type: 'number' },
      },
      required: ['admin_id', 'mes', 'ano'],
    },
  },
  {
    name: 'listar_lancamentos',
    description: 'Lista lançamentos contábeis de um período.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        mes: { type: 'number' },
        ano: { type: 'number' },
        conta_id: { type: 'string', description: 'Filtrar por conta específica do plano de contas' },
      },
      required: ['admin_id', 'mes', 'ano'],
    },
  },
];

export async function executarFinanceiroTool(
  nome: string,
  args: Record<string, any>,
  supabase: SupabaseClient,
) {
  switch (nome) {
    case 'listar_contas_receber':
      return listarContasReceber(args, supabase);
    case 'listar_contas_pagar':
      return listarContasPagar(args, supabase);
    case 'buscar_resumo_financeiro':
      return buscarResumoFinanceiro(args, supabase);
    case 'listar_lancamentos':
      return listarLancamentos(args, supabase);
    default:
      return null;
  }
}

async function listarContasReceber(args: any, supabase: SupabaseClient) {
  let query = supabase
    .from('admin_contas_receber')
    .select(`
      id, descricao, valor_total, status, criado_em,
      admin_parcelas_receber(id, numero_parcela, valor, data_vencimento, status, pagbank_status)
    `)
    .eq('admin_id', args.admin_id)
    .order('criado_em', { ascending: false });

  if (args.status) query = query.eq('status', args.status);

  const { data, error } = await query.limit(50);
  if (error) throw error;
  return { contas: data, total: data?.length ?? 0 };
}

async function listarContasPagar(args: any, supabase: SupabaseClient) {
  let query = supabase
    .from('admin_contas_pagar')
    .select(`
      id, descricao, valor_total, status, criado_em,
      admin_parcelas_pagar(id, numero_parcela, valor, data_vencimento, status)
    `)
    .eq('admin_id', args.admin_id)
    .order('criado_em', { ascending: false });

  if (args.status) query = query.eq('status', args.status);

  const { data, error } = await query.limit(50);
  if (error) throw error;
  return { contas: data, total: data?.length ?? 0 };
}

async function buscarResumoFinanceiro(args: any, supabase: SupabaseClient) {
  const inicio = `${args.ano}-${String(args.mes).padStart(2, '0')}-01`;
  const fim = new Date(args.ano, args.mes, 0).toISOString().split('T')[0];

  const [receber, pagar] = await Promise.all([
    supabase
      .from('admin_parcelas_receber')
      .select('valor, status, data_vencimento')
      .eq('admin_id', args.admin_id)
      .gte('data_vencimento', inicio)
      .lte('data_vencimento', fim),
    supabase
      .from('admin_parcelas_pagar')
      .select('valor, status, data_vencimento')
      .eq('admin_id', args.admin_id)
      .gte('data_vencimento', inicio)
      .lte('data_vencimento', fim),
  ]);

  const somarPor = (rows: any[], status: string) =>
    (rows ?? []).filter((r) => r.status === status).reduce((s, r) => s + (r.valor ?? 0), 0);

  return {
    periodo: `${args.mes}/${args.ano}`,
    receber: {
      pendente: somarPor(receber.data ?? [], 'pendente'),
      pago: somarPor(receber.data ?? [], 'pago'),
      vencido: somarPor(receber.data ?? [], 'vencido'),
    },
    pagar: {
      pendente: somarPor(pagar.data ?? [], 'pendente'),
      pago: somarPor(pagar.data ?? [], 'pago'),
      vencido: somarPor(pagar.data ?? [], 'vencido'),
    },
  };
}

async function listarLancamentos(args: any, supabase: SupabaseClient) {
  const inicio = `${args.ano}-${String(args.mes).padStart(2, '0')}-01`;
  const fim = new Date(args.ano, args.mes, 0).toISOString().split('T')[0];

  let query = supabase
    .from('lancamentos')
    .select('id, data, historico, valor, tipo, conta_debito_id, conta_credito_id')
    .eq('admin_id', args.admin_id)
    .gte('data', inicio)
    .lte('data', fim)
    .order('data', { ascending: false });

  if (args.conta_id) {
    query = query.or(`conta_debito_id.eq.${args.conta_id},conta_credito_id.eq.${args.conta_id}`);
  }

  const { data, error } = await query.limit(100);
  if (error) throw error;
  return { lancamentos: data, total: data?.length ?? 0 };
}
