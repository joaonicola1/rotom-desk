[← Rotom Desk](../README.md)

# Como os três módulos compartilham a sessão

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

O [painel de PvP](../extension/src/pvp/panel.js) lê o ranking mensal quando a tabela está disponível. Com o painel aberto, consulta o Tracker público do jogo usando o apelido visível. Salva as partidas e indica lacunas. A busca da vaga só inicia quando solicitada pelo jogador.

## Dados locais e privacidade

| Grupo | Separação |
| --- | --- |
| Preferências dos atalhos | Perfil da extensão |
| Anúncios, vendas públicas e carteira | Perfil da extensão, em índices separados |
| Medição de bolas | Treinador |
| PvP mensal e Tracker | Treinador e respectivo período |

As permissões `storage` e `unlimitedStorage` atendem ao armazenamento no perfil. A extensão mantém os próprios limites de retenção. Não há serviço externo de telemetria do projeto. A consulta do Tracker é feita no domínio do jogo. O CSV da tabela pública exclui comprador e vendedor.

A [demonstração](../demo/template.html) substitui armazenamento e respostas por dados em memória e bloqueia conexões externas. O gerador inclui os módulos de interface e o modelo, omite a ponte de rede e exclui a carga de migração. O conteúdo da demonstração não é importado pela extensão.
