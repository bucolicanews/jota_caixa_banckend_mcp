import { SupabaseClient } from '@supabase/supabase-js';
import { Tool } from '@modelcontextprotocol/sdk/types.js';

export const contabilToolDefinitions: Tool[] = [
  {
    name: 'listar_plano_contas',
    description: 'Lista o plano de contas hierárquico do admin.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        tipo: { type: 'string', enum: ['Ativo', 'Passivo', 'Resultado', 'PL'] },
      },
      required: ['admin_id'],
    },
  },
  {
    name: 'buscar_dre',
    description: 'Demonstração do Resultado do Exercício de um período.',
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
    name: 'buscar_balancete',
    description: 'Balancete de verificação: saldos débito/crédito por conta.',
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
];

export async function executarContabilTool(
  nome: string,
  args: Record<string, any>,
  supabase: SupabaseClient,
) {
  switch (nome) {
    case 'listar_plano_contas':
      return listarPlanoContas(args, supabase);
    case 'buscar_dre':
      return buscarDRE(args, supabase);
    case 'buscar_balancete':
      return buscarBalancete(args, supabase);
    default:
      return null;
  }
}

async function listarPlanoContas(args: any, supabase: SupabaseClient) {
  let query = supabase
    .from('plano_contas')
    .select('id, codigo, nome, tipo, natureza, nivel, conta_pai_id, ativo')
    .eq('admin_id', args.admin_id)
    .eq('ativo', true)
    .order('codigo');

  if (args.tipo) query = query.eq('tipo', args.tipo);

  const { data, error } = await query;
  if (error) throw error;
  return { contas: data, total: data?.length ?? 0 };
}

async function buscarDRE(args: any, supabase: SupabaseClient) {
  const inicio = `${args.ano}-${String(args.mes).padStart(2, '0')}-01`;
  const fim = new Date(args.ano, args.mes, 0).toISOString().split('T')[0];

  const { data: lancamentos, error } = await supabase
    .from('lancamentos')
    .select(`
      valor, tipo,
      conta_debito:plano_contas!conta_debito_id(codigo, nome, tipo, natureza),
      conta_credito:plano_contas!conta_credito_id(codigo, nome, tipo, natureza)
    `)
    .eq('admin_id', args.admin_id)
    .gte('data', inicio)
    .lte('data', fim);

  if (error) throw error;

  let receitas = 0;
  let despesas = 0;

  for (const l of lancamentos ?? []) {
    const credito = l.conta_credito as any;
    const debito = l.conta_debito as any;
    if (credito?.tipo === 'Resultado' && credito?.natureza === 'Credora') receitas += l.valor ?? 0;
    if (debito?.tipo === 'Resultado' && debito?.natureza === 'Devedora') despesas += l.valor ?? 0;
  }

  return {
    periodo: `${args.mes}/${args.ano}`,
    receitas,
    despesas,
    resultado: receitas - despesas,
    lucro: receitas > despesas,
  };
}

async function buscarBalancete(args: any, supabase: SupabaseClient) {
  const inicio = `${args.ano}-${String(args.mes).padStart(2, '0')}-01`;
  const fim = new Date(args.ano, args.mes, 0).toISOString().split('T')[0];

  const { data: lancamentos, error } = await supabase
    .from('lancamentos')
    .select('valor, conta_debito_id, conta_credito_id')
    .eq('admin_id', args.admin_id)
    .gte('data', inicio)
    .lte('data', fim);

  if (error) throw error;

  const saldos: Record<string, { debito: number; credito: number }> = {};

  for (const l of lancamentos ?? []) {
    if (l.conta_debito_id) {
      saldos[l.conta_debito_id] ??= { debito: 0, credito: 0 };
      saldos[l.conta_debito_id].debito += l.valor ?? 0;
    }
    if (l.conta_credito_id) {
      saldos[l.conta_credito_id] ??= { debito: 0, credito: 0 };
      saldos[l.conta_credito_id].credito += l.valor ?? 0;
    }
  }

  return { periodo: `${args.mes}/${args.ano}`, saldos_por_conta: saldos };
}
