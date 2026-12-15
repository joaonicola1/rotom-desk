# Privacidade

Versão 1.9.0 · 14 de dezembro de 2026

Rotom Desk é um painel independente para analisar sua progressão no PokéIdle. A extensão atua em `https://pokeidle.io/app*`. O código e a avaliação de preços rodam no dispositivo, sem servidor do desenvolvedor, anúncios ou telemetria.

O Radar de upgrades guarda filtros e espécies escolhidas por treinador. Lê o saldo, o nível e a equipe visível para orientar trocas. Ativá-lo liga a coleta pública da Feira. Cada treinador pode importar uma tabela de até 5.000 vendas de Pokémon em Coins. Só preços, datas e atributos ficam na extensão, sem os nomes de compradores e vendedores. Para remover a tabela use **Guia → Radar → Upgrades → Vendas do CSV oficial**.

## Dados usados pelo painel

- Negociação e revenda no Hubzy guarda por treinador os parâmetros de treino, até 100 sinais por sete dias e 500 registros manuais por código. O CSV de Pokémon é opcional e lido localmente. São mantidos até 200 negócios da conta e 50 pares de cada tipo com apelidos de compradores e vendedores, além do resumo de até 20 revendedores da última importação. O arquivo completo não é gravado. Esses registros ficam fora das consultas do MCP. A rotação do cache descarta apenas ofertas e vendas públicas antigas.

- O painel lê dados do jogo visíveis na página, como apelido, ranking, partidas, saldos de bolas e anúncios. O apelido separa as medições de PvP e estoque por treinador no perfil local. A medição de bolas guarda os totais da sessão e até 60 registros de consumo, um por minuto, além da janela e duração escolhidas. A busca do Guia identifica localmente as espécies na equipe e na página visível do depósito. O Guia salva os elencos, medições e alertas que você cria. O perfil local guarda até três atalhos favoritos. A busca de ferramentas fica na memória da página. O Radar guarda até 30 avisos, as últimas 100 alterações de regras, até 200 identificadores de anúncios marcados e as preferências de reposição. Saldo e estoque informados na simulação de reposição não são salvos pelo Radar.

- O Top Catch é opcional. Após iniciar a simulação, a extensão consulta sua lista semanal e o ranking de capturas pela conexão do jogo a cada minuto, mesmo com o painel recolhido. Usa nível, área, espécie, abates e bloqueios de combate para sugerir uma rota. Salva por treinador a meta, o modo de treino, os limites, consumo observado, médias de abate e último ponto confirmado. A lista e o corte ficam em memória. Pause para interromper as consultas e use Nova sessão para apagar a medição. A simulação não lança bolas nem muda de hunt.

- O PvP lê as respostas do ranking mensal do PokéIdle. Ao abrir o painel, ele consulta o ranking pela conexão do jogo a cada cinco minutos. Guarda PR, vaga, elegibilidade, partidas válidas e corte no perfil. Ao expandir as partidas, envia o apelido ao Tracker do PokéIdle a cada minuto para obter resultados públicos. Por padrão, as consultas param ao fechar o painel ou ocultar a página. A opção “Monitorar com o painel fechado” permite as duas consultas em segundo plano para esse treinador. Desmarque a opção e feche o painel para interrompê-las.

- Por padrão, a coleta global fica desligada. Em Feira → Coleta, você pode ativar consultas periódicas pela conexão da sessão com o PokéIdle. A extensão observa mensagens de mercado e guarda campos públicos de anúncios e, se escolhido, vendas em Coins e Gemas. A avaliação opcional usa a equipe, o depósito e o bolso aberto da mochila. Os campos da ficha são avaliados no dispositivo. A coleta continua com a barra recolhida. Desmarque os controles para pausar. A simulação nunca envia ordens de compra ou venda.

- Evolução e competição usa as consultas existentes do Tracker para guardar por treinador até 1.500 partidas dos últimos sete dias, com horário, espécies da equipe, apelido do adversário, resultado, variação de PR e dano recebido por tipo nas derrotas. Essas informações detalhadas ficam no perfil local e não são enviadas ao MCP. Os campos do simulador ficam na tela enquanto ela estiver aberta.
- A Feira real no Hubzy começa desligada. Uma autorização separada para o treinador permite comprar lotes em Coins. Ela sobrevive à recarga e guarda localmente o teto, as categorias, o início e o estado das tentativas, com número do anúncio, produto, quantidade, custo, alvo, estimativa e horário. O teste usa o RMT do jogo e verifica o vendedor na tela, sem guardar seu nome. Não reinveste, não usa Gemas e não anuncia. Desligar bloqueia novas tentativas. Um pedido enviado pode ser concluído pelo jogo.
- Economia e patrimônio mantém por treinador até 500 vendas lidas no RMT, custos e pensões informados no Guia. As carteiras virtuais guardam saldo, histórico de até 40 saídas, estoque e identificadores de até 500 ofertas e vendas recentes em cada moeda. Os cálculos usam a coleta da Feira e ficam no perfil local.
- No Hubzy 2.7, o relatório local usa por treinador até sete dias de totais de farm por minuto em 169 blocos horários rotativos, o último diagnóstico do sniper, as fichas da coleção, os planos e os torneios. O [MCP local](../mcp/README.md#resumo-pessoal-opcional) exige um vínculo por treinador e duas escolhas separadas para resumo e estratégia. Consultas públicas de mercado continuam independentes. O perfil do sistema precisa ser privado. Quem controla os arquivos do mesmo usuário do computador também pode ler os dados locais.

- No Hubzy 2.2, o Farm inteligente usa os eventos da caça para calcular XP, abates, consumo, Coins, capturas e drops por intervalo. O perfil guarda a pausa e o objetivo por treinador, até 96 grupos diários de medições por hunt, evento e bicicleta e até 24 fichas de avaliação por grupo. A comparação usa até sete dias. O Radar de itens em Gemas usa a coleta da Feira, a última leitura dos anúncios próprios e o saldo visível. Salva a hora de leitura de cada item, a pausa e o retorno mínimo, sem guardar o saldo. Os dois painéis podem ser pausados no Guia.

- No Hubzy, as compras do Guia começam desligadas. A reposição contínua usa Coins sem prazo ou limite de gasto. O perfil local guarda por treinador a opção de manter a reposição ligada, os itens, os mínimos e as quantidades desejadas. Também registra o andamento dos lotes e o estoque anterior de pedidos pendentes para evitar repetições. Ao reabrir o jogo, a reposição volta para o mesmo treinador até você desligá-la no Guia. A compra avulsa no RMT autoriza uma tentativa por até 15 minutos com Coins ou Gemas. A extensão lê o treinador, o saldo, os estoques e a oferta visível, incluindo o vendedor para conferir o anúncio. Pode abrir o Market, atualizar o RMT e acionar os botões do jogo. A autorização do RMT e o último resultado ficam na memória da página. Fechar ou recarregar a página encerra a busca no RMT. Parar não desfaz um pedido já enviado.

- No Hubzy, o sniper lê as fichas públicas em Coins e Gemas das consultas automáticas e manuais. Por treinador, o perfil guarda a formação de PvP e os limites por moeda, a autorização de uma tentativa na moeda escolhida, o último uso e até 20 oportunidades com hora, anúncio, espécie, vaga, preço, moeda, origem, motivo e tempos locais. Esse histórico não guarda vendedor ou saldo.

- Preferências, observações de mercado, carteiras fictícias, resultados dos testes de estratégia, alertas e planos são compartilhados entre treinadores do mesmo perfil da extensão. Use perfis separados em computadores compartilhados.

## Armazenamento e exclusão

As permissões de armazenamento local e armazenamento ampliado permitem manter histórico e modelos de simulação no dispositivo. Os anúncios são mantidos por até sete dias. O coletor limita o histórico de vendas a 30 dias, 20 mil registros e 20 MB, dentro do limite geral de 50 MB. Preferências, carteira, medições e outros registros podem permanecer até a remoção. O radar guarda os últimos 30 avisos. Arquivos exportados por você ficam fora da extensão.

Para apagar os dados deste perfil, remova a extensão em Gerenciar extensões do Chrome ou no Hubzy. Exclua separadamente os CSVs baixados. Remover um atalho só muda sua visibilidade.

## Compartilhamento e apoio

Não vendemos dados, não os transferimos a anunciantes nem os usamos para crédito. O uso dos dados segue a política de dados do usuário da Chrome Web Store, incluindo os requisitos de uso limitado. As solicitações necessárias para os recursos do jogo vão ao PokéIdle. Links externos, inclusive o apoio opcional quando disponível, só abrem ao clicar. O provedor escolhido processa o pagamento em seu próprio site. Rotom Desk não recebe dados bancários e todos os recursos são gratuitos.

[Contato e suporte no GitHub](https://github.com/joaonicola1/rotom-desk/issues). Não inclua dados privados em relatos públicos.
