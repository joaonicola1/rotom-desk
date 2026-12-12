[← Rotom Desk](../README.md)

# Como os quatro módulos compartilham a sessão

A extensão usa um [manifesto V3](../extension/manifest.json), um popup e uma barra. Ela roda nas páginas `https://pokeidle.io/app*`. Cada painel tem sua própria árvore de elementos em Shadow DOM, evitando interferência entre o CSS do jogo e o da ferramenta.

```mermaid
flowchart LR
    J[Jogo] -->|Ofertas e vendas| B[Ponte de mercado]
    B --> C[Validação e fila]
    C --> O[(Anúncios)]
    C --> H[(Vendas públicas)]
    O --> S[Simulador]
    M[Modelo e comparáveis] --> S
    S --> F[Feira]
    H --> F
    J -->|Saldos visíveis| A[Bolas]
    J -->|Tabela mensal| P[PvP]
    T[Tracker público] --> P
    F --> D[Rotom Desk]
    A --> D
    P --> D
```

## Mercado

A [ponte](../extension/src/global-market-bridge.js) é carregada no contexto principal da página no início do documento. Usa a conexão que o jogo já estabeleceu. O [protocolo](../extension/src/global-market-protocol.js) admite consultas de mercado específicas e separa as respostas públicas das demais mensagens. As outras rotinas rodam no contexto isolado da extensão.

O [coletor](../extension/src/global-market-collector.js) serializa as consultas. Mantém no mínimo sete segundos entre envios e insere uma consulta de vendas após sete leituras regulares. Alterna Pokémon e itens e revisita a primeira página durante leituras profundas. A sequência de páginas pode ser 0, 1, 0, 2, 0, 3.

Um ID de venda público identifica o registro quando disponível. Sem ID, a assinatura combina horário, produto, quantidade, valor e atributos. Duas vendas idênticas no mesmo instante podem ser agrupadas. O número de duplicações e as lacunas conhecidas aparecem no painel. Mudanças no mercado entre páginas ainda podem causar perdas de cobertura.

O [motor de simulação](../extension/src/auto-sim.js) usa uma carteira fictícia separada dos cenários manuais. Uma reserva bloqueia capital, um sorteio perdido libera a reserva e uma vitória virtual cria uma posição. A liquidação depende das hipóteses configuradas. Nenhuma dessas transições dispara uma ordem no jogo.

## Bolas e PvP

O [monitor de estoque](../extension/src/capture/page.js) observa a quantidade de Ultra e Beast Balls na interface. As [métricas](../extension/src/capture/metrics.js) separam consumo, reposição e intervalos sem observação confiável.

O [painel de PvP](../extension/src/pvp/panel.js) lê o ranking mensal quando a tabela está disponível. Com Partidas recentes expandida e a página visível, consulta o Tracker público do jogo usando o apelido visível. Salva as partidas e indica lacunas. A busca da vaga só inicia quando solicitada pelo jogador.

## Guia

O [motor do Guia](../extension/src/guide/engine.js) compartilha funções entre o painel e a aba da extensão. Usa dados compactos da Pokédex local. A consulta de preços lê o armazenamento em lotes. O Radar recebe as ofertas do coletor existente e não cria outra conexão.

- **Hunts** usa o melhor multiplicador ofensivo, a maior razão entre ataque e defesa de cada categoria e a resistência base do alvo ponderada pelo nível. No modo XP, pondera a recompensa por abate e o risco de receber golpes super eficazes. A classificação só sugere quais áreas medir. A chance de ver shiny usa o volume de lançamentos por hora e a chance por arremesso, de 1 em 24.000 ou 1 em 12.000 com boost. Outland fica fora.
- **Equipe** testa todas as combinações de cinco entre até doze espécies. Cada tipo coberto vale três pontos, cada resistência vale dois e cada fraqueza sem resistência desconta dois. Um contra-ataque favorável e seguro a um rival vale cinco. Empates mantêm a primeira combinação. A fileira segue o alcance base de cada espécie.
- **Treino** é um modelo próprio e reproduzível com semente fixa. Usa stats base acrescidos de 32, HP multiplicado por 1,5, golpes normalizados de poder 60 e variação de dano e iniciativa. Cada lado ataca a fileira ocupada mais próxima. Duelo sem vencedor após 50 turnos conta como empate. O modelo não reproduz combate oficial, movimento, passivas, qualidade individual nem recargas.

## Dados locais e privacidade

| Grupo | Separação |
| --- | --- |
| Preferências dos atalhos | Perfil da extensão |
| Anúncios, vendas públicas e carteira | Perfil da extensão, em índices separados |
| Medição de bolas | Treinador |
| PvP mensal e Tracker | Treinador e respectivo período |

As permissões `storage` e `unlimitedStorage` atendem ao armazenamento no perfil. A extensão mantém os próprios limites de retenção. Não há serviço externo de telemetria do projeto. A consulta do Tracker é feita no domínio do jogo. O CSV da tabela pública exclui comprador e vendedor.

A [demonstração](../demo/template.html) substitui armazenamento e respostas por dados em memória e bloqueia conexões externas. O gerador inclui os módulos de interface e o modelo, omite a ponte de rede e exclui a carga de migração. O conteúdo da demonstração não é importado pela extensão.
