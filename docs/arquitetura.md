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

O [motor de simulação](../extension/src/auto-sim.js) usa uma carteira fictícia separada dos cenários manuais. Uma reserva bloqueia capital, um sorteio perdido libera a reserva e uma vitória virtual cria uma posição. O [módulo de comparação](../extension/src/market-trials.js) consome os mesmos dados públicos para a carteira original e os quatro cenários. O coletor entrega as vendas novas depois da gravação e o carregamento inicial recupera o histórico local. A identificação de vendas usadas fica dentro de cada carteira para impedir crédito duplicado após recarga. A margem dinâmica e os limites estão descritos no [modelo](modelo.md). Nenhuma dessas transições dispara uma ordem no jogo.

### Preço e liquidez das pedras

O [filtro de pedras](../extension/src/stone-market.js) lê o histórico público local em Coins. Normaliza lotes, agrupa pelo nome e confere o ID quando as duas fontes o informam. Cada minuto de venda tem o mesmo peso. A mediana do minuto reduz o efeito de ordens fracionadas, sem identificar nem classificar compradores. A entrada também exige os comparáveis da vitrine. A margem é calculada depois da comissão, com arredondamento para baixo em Coins inteiras.

O teste usa os horários de venda e de coleta, ambos estritamente anteriores à decisão. Não usa o horário de uma coleta posterior para reconstruir o passado. O filtro se aplica a itens cujo nome termina em Stone, excluindo fragmentos. As posições antigas são preservadas. Reservas ainda em disputa sem evidência do novo filtro precisam ser reavaliadas antes de uma compra virtual.

## Bolas e PvP

O [monitor de estoque](../extension/src/capture/page.js) observa a quantidade de Ultra e Beast Balls na interface. As [métricas](../extension/src/capture/metrics.js) separam consumo, reposição e intervalos sem observação confiável. O painel guarda até 60 registros, um por minuto, com tempo ativo e gasto por tipo de bola para as janelas de 15 e 60 minutos. A previsão usa o mesmo período para gasto e tempo. As preferências de duração e janela acompanham a sessão.

O [painel de PvP](../extension/src/pvp/panel.js) consulta o ranking pela mensagem fixa `pvp.mensal` no WebSocket do jogo. A ponte descarta os nomes e separa posição bruta de vaga premiada. A busca aproveita a página anterior e limita cada ciclo a oito páginas, com pelo menos sete segundos de intervalo entre consultas de PvP. O horário de coleta só avança quando uma resposta é recebida. O PR e o corte expiram para projeções após dez minutos.

O painel visível atualiza o mês a cada cinco minutos. Expandir as partidas habilita o Tracker a cada minuto. O monitoramento opcional por treinador mantém ambos ativos com o painel fechado. O Tracker usa o apelido visível, guarda os resultados por semana, sinaliza lacunas e aguarda pelo menos 15 minutos em caso de HTTP 429. O PR semanal fica fora das projeções mensais.

## Guia

O [seletor](../extension/src/guide/picker.js) combina a Pokédex local com nomes reconhecidos na equipe e na página visível do depósito. O filtro não solicita dados ao servidor. Só as espécies confirmadas pelo jogador entram no plano.

O [motor do Guia](../extension/src/guide/engine.js) compartilha funções entre o painel e a aba da extensão. Usa dados compactos da Pokédex local. A consulta de preços lê o armazenamento em lotes. O Radar recebe as ofertas do coletor existente e não cria outra conexão.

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
