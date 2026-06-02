import { SupabaseClient } from '@supabase/supabase-js';
import { Tool } from '@modelcontextprotocol/sdk/types.js';

export const contabilToolDefinitions: Tool[] = [
  {
    name: 'listar_plano_contas',
    description: 'Lista o plano de contas. Filtra por tipo via flags is_conta_resultado, is_conta_patrimonial.',
    inputSchema: {
      type: 'object',
      properties: {
        admin_id: { type: 'string' },
        apenas_analiticas: { type: 'boolean', description: 'Retorna só contas analíticas (folhas)' },
        tipo: { type: 'string', enum: ['resultado', 'patrimonial', 'caixa_banco'] },
      },
      required: ['admin_id'],
    },
  },
  {
    name: 'buscar_dre',
    description: 'Demonstração do Resultado: soma lançamentos de contas de resultado no período.',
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
    description: 'Balancete: saldo por conta contábil no período.',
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
    case 'listar_plano_contas': return listarPlanoContas(args, supabase);
    case 'buscar_dre': return buscarDRE(args, supabase);
    case 'buscar_balancete': return buscarBalancete(args, supabase);
    default: return null;
  }
}

async function listarPlanoContas(args: any, supabase: SupabaseClient) {
  let query = supabase
    .from('plano_contas')
    .select('id, Conta, Descricao, Analitica, saldo_tipo, is_conta_resultado, is_conta_patrimonial, is_caixa, is_banco, codigo_reduzido')
    .eq('proprietario_id', args.admin_id)
    .order('Conta');

  if (args.apenas_analiticas) query = query.eq('Analitica', true);
  if (args.tipo === 'resultado') query = query.eq('is_conta_resultado', true);
  if (args.tipo === 'patrimonial') query = query.eq('is_conta_patrimonial', true);
  if (args.tipo === 'caixa_banco') query = query.eq('is_caixa_banco', true);

  const { data, error } = await query.limit(200);
  if (error) throw error;
  return { contas: data, total: data?.length ?? 0 };
}

async function buscarDRE(args: any, supabase: SupabaseClient) {
  const inicio = `${args.ano}-${String(args.mes).padStart(2, '0')}-01`;
  const fim = new Date(args.ano, args.mes, 0).toISOString().split('T')[0];

  // Busca contas de resultado
  const { data: contas } = await supabase
    .from('plano_contas')
    .select('id, Conta, Descricao, saldo_tipo')
    .eq('proprietario_id', args.admin_id)
    .eq('is_conta_resultado', true)
    .eq('Analitica', true);

  if (!contas?.length) return { periodo: `${args.mes}/${args.ano}`, receitas: 0, despesas: 0, resultado: 0 };

  const ids = contas.map((c) => c.id);

  const { data: lancamentos, error } = await supabase
    .from('lancamentos')
    .select('valor, tipo, conta_contabil_id')
    .eq('proprietario_id', args.admin_id)
    .in('conta_contabil_id', ids)
    .gte('data_movimentacao', inicio)
    .lte('data_movimentacao', fim);

  if (error) throw error;

  let receitas = 0;
  let despesas = 0;

  for (const l of lancamentos ?? []) {
    const conta = contas.find((c) => c.id === l.conta_contabil_id);
    if (!conta) continue;
    const saldoTipo = conta.saldo_tipo?.toLowerCase() ?? '';
    if (saldoTipo === 'credora' || l.tipo === 'entrada') receitas += l.valor ?? 0;
    else despesas += l.valor ?? 0;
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
    .select('valor, tipo, conta_contabil_id')
    .eq('proprietario_id', args.admin_id)
    .gte('data_movimentacao', inicio)
    .lte('data_movimentacao', fim);

  if (error) throw error;

  const saldos: Record<string, { entradas: number; saidas: number; saldo: number }> = {};

  for (const l of lancamentos ?? []) {
    const id = l.conta_contabil_id;
    if (!id) continue;
    saldos[id] ??= { entradas: 0, saidas: 0, saldo: 0 };
    if (l.tipo === 'entrada') {
      saldos[id].entradas += l.valor ?? 0;
      saldos[id].saldo += l.valor ?? 0;
    } else {
      saldos[id].saidas += l.valor ?? 0;
      saldos[id].saldo -= l.valor ?? 0;
    }
  }

  return {
    periodo: `${args.mes}/${args.ano}`,
    contas: Object.entries(saldos).map(([conta_id, s]) => ({ conta_id, ...s })),
    total_contas: Object.keys(saldos).length,
  };
}
