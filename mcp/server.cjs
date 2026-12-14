'use strict';

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { reader, SourceError } = require('./source.cjs');
const market = require('./market.cjs');

const name = z.string().trim().min(1).max(100).describe('Nome exato, sem diferenciar acentos ou maiúsculas.');
const level = z.int().min(1).max(9999999);
const money = z.int().positive();
const note = z.number().min(0).max(10);
const iv = z.int().min(0).max(192);
const minutes = z.int().min(1).max(10080).describe('Idade máxima da observação, em minutos. Use 60 para a janela do painel.');
const paging = { inicio: z.int().min(0).max(150000).default(0), limite: z.int().min(1).max(40).default(10) };
const filters = {
  tipo: z.enum(['pokemon', 'item']).default('pokemon'), moeda: z.enum(['Coins', 'Gemas']).default('Coins'),
  teto: money.optional().describe('Preço máximo por unidade na moeda escolhida.'),
  nivelMin: level.optional(), nivelMax: level.optional(), potencia: z.int().min(1).max(5).optional(),
  notaMin: note.optional(), ivMin: iv.optional(), shiny: z.boolean().optional(), ...paging
};
function account({assets, pvp, sniper, farm, tips}, {area}) {
  const saldo = assets.balances.at(-1) ?? null;
  if (area === 'patrimonio') return {patrimonio: assets};
  if (area === 'farm') return {farm};
  if (area === 'sniper') return {sniper};
  if (area === 'pvp') return {pvp};
  return {
    saldo, pvp: pvp.windows[0] ?? null, pvpEstimado: true, partidasAte: pvp.fetchedAt,
    ultimaHunt: farm.hunts[0] ?? null, melhorHunt: farm.best,
    sniper: {...sniper, alerts: sniper.alerts.slice(0, 3)}, sugestoes: tips
  };
}
const tools = [
  ['rotom_conta', 'Resumo local autorizado em Minha conta. Horários em ms Unix. PvP atribuído por intervalo desde a leitura da formação. Estoques e anúncios parciais, alertas sem garantia de disponibilidade.', {
    treinador: z.string().trim().min(1).max(64).describe('Nome exato do treinador, incluindo maiúsculas.'),
    area: z.enum(['resumo', 'patrimonio', 'farm', 'pvp', 'sniper']).default('resumo')
  }, account],
  ['rotom_status', 'Verificar atualização, falhas e quantidades no cache local da Rotom Desk no Hubzy.', {}, market.status],
  ['rotom_ofertas', 'Consultar anúncios observados de Pokémon ou itens do RMT. Mantém todos os exemplares. A janela padrão é de 24 h. Confirme disponibilidade no jogo antes de comprar.', {
    ...filters, nome: name.optional(), minutos: minutes.default(1440),
    anuncio: z.string().regex(/^\d{1,24}$/).optional(),
    ordem: z.enum(['preco', 'recente', 'pvp', 'nivel']).default('preco'),
    incluirVendasCompativeis: z.boolean().default(false).describe('Inclui anúncios com venda posterior de mesma ficha, moeda e preço para conferência.')
  }, market.offers],
  ['rotom_vendas', 'Consultar vendas públicas concluídas na amostra local. Retorna quantidade e preço médio por unidade, com filtro de espécie ou item.', {
    ...filters, nome: name, dias: z.int().min(1).max(30).default(7)
  }, market.sales],
  ['rotom_revenda_itens', 'Simular a revenda de lotes em Gemas com a última página por item, comissão, saldo informado e volume vendido. Não lê o saldo da conta. Use incluirDescartes para consultar motivos de exclusão.', {
    saldo: z.int().nonnegative(), retornoMin: z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(20)]).default(5),
    nome: name.optional(), incluirDescartes: z.boolean().default(false), ...paging
  }, market.gemResale],
  ['rotom_upgrades', 'Comparar ofertas em Coins com os cinco Pokémon informados. Retorna cada exemplar por cobertura de tipos, perdas e preço, com poder estimado e vendas comparáveis. Saldo e níveis são parâmetros da simulação.', {
    equipe: z.array(z.object({ nome: name, nivel: level }).strict()).length(5),
    vagas: z.array(name).min(1).max(5).optional().describe('Titulares que podem sair. Por padrão usa as duas vagas do critério automático do radar.'),
    saldo: z.int().nonnegative(), nivelTreinador: level, teto: money.default(100000000),
    nivelMin: level.default(800), notaMin: note.default(3.5), ivMin: iv.default(100),
    nome: name.optional(), minutos: minutes.default(60), ...paging
  }, market.upgrades]
];

function createServer(read = reader()) {
  const server = new McpServer({ name: 'rotom-desk', version: require('./package.json').version });
  for (const [id, description, shape, query] of tools) {
    server.registerTool(id, {
      description, inputSchema: z.strictObject(shape),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, async args => {
      try {
        if (args.nivelMin > args.nivelMax) throw new SourceError('Faixa de nível invertida.');
        if (args.tipo === 'item' && (['nivelMin','nivelMax','potencia','ivMin','shiny','notaMin'].some(k => args[k] !== undefined)
          || ['pvp','nivel'].includes(args.ordem))) throw new SourceError('Itens não aceitam filtros ou ordenação de Pokémon.');
        const data = query(await read(args.treinador), args);
        return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
      } catch (e) {
        const text = e instanceof SourceError ? e.message : 'Falha na consulta local. Confira a instalação da Rotom Desk no Hubzy.';
        return { isError: true, content: [{ type: 'text', text }] };
      }
    });
  }
  return server;
}

if (require.main === module) {
  createServer().connect(new StdioServerTransport()).catch(() => {
    console.error('Falha ao iniciar Rotom Desk MCP.');
    process.exitCode = 1;
  });
}
module.exports = { createServer };
