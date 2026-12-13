# Sniper de upgrades do PvP · Hubzy 1.8

Em **Guia → Sniper de upgrades PvP**, use **Ler equipe do PvP**. A Rotom abre o tabuleiro por um instante e compara os cinco titulares dessa formação, inclusive os que estão na Coleção. As duas vagas de menor poder vêm marcadas. Confira a seleção antes de ativar.

- **Ativar só avisos** destaca ofertas no botão do Guia. Abra o sniper para ver preço, contagem da retenção, ganho, alcance e custo por ponto. A reposição de itens e o radar da equipe de caça têm controles próprios.
- **Permitir uma compra automática** exige apertar o botão de autorização. A primeira tentativa consome a autorização, mesmo se o pedido falhar. Confira o resultado em **RMT → Histórico de compras**. O sniper continua em **Só avisos**.
- **Cancelar compra e só avisar** revoga a autorização. **Desligar sniper** interrompe também o monitoramento. Esc durante a conferência cancela a autorização. Uma ação já enviada ao jogo não é desfeita.

A opção escolhida fica salva neste perfil, por treinador, inclusive após recarregar. Uma nova instalação começa desligada. Para comprar, mantenha o jogo conectado, a aba visível, a coleta da Feira ligada e os menus do jogo fechados. O sniper espera a reposição terminar o lote atual. Pode abrir o PvP e ajustar os filtros do RMT quando houver uma oportunidade. Interagir com o jogo durante a conferência interrompe o fluxo.

## Como comparar

O ganho percentual é a diferença entre o poder PvP do candidato e o do titular, dividida pela soma do poder dos cinco Pokémon atuais. O sniper exige cobertura de 18 tipos no ataque e na defesa segundo a tabela do Guia. O candidato precisa caber no saldo, no limite em Coins e no nível do treinador. Entre ofertas elegíveis observadas juntas, o menor custo em Coins por ponto de poder ganho tem prioridade. Não há previsão de vitória. Alcance, posição e passivas podem alterar o resultado.

Apenas novas leituras da Feira entram na análise, por no máximo dois minutos. A primeira página em Coins ganha prioridade sem encurtar o intervalo do coletor. O catálogo antigo não dispara compras. A coleta pode perder anúncios curtos. O cálculo local usa os mesmos dados do [servidor MCP](../mcp/README.md). Fichas sem estimativa confiável ficam de fora.

Antes de tentar, o sniper relê o PvP. Trocar os titulares desliga a autorização na conferência. O jogo precisa mostrar o anúncio exato, ficha compatível, poder confirmado e compra liberada. A extensão verifica novamente moeda, valor, vendedor e saldo no diálogo. Se não houver confirmação, a oportunidade pode passar. A troca de titular e a venda de Pokémon continuam manuais.

Para verificar a implementação, rode `node --test tests/sniper.test.js`. Depois de gerar e extrair o ZIP de Hubzy, use `ROTOM_EXTENSION=/caminho/extraido node scripts/test_sniper.cjs` com Chrome e playwright-core. A simulação roda em perfil descartável sem conexão com o jogo.

## Velocidade de detecção

Em **Velocidade de detecção**, a mediana e o P90 medem o tempo do início da consulta até a análise, incluindo a resposta e a gravação local. O P90 indica o tempo em que 90% das análises terminaram. A frequência de consulta aparece separada. As estatísticas da primeira página de Pokémon em Coins usam até 60 amostras da sessão. Cada combinação de anúncio, preço e liberação conta uma vez nas últimas mil oportunidades distintas. A antecedência usa a hora de liberação informada pelo jogo e o relógio do aparelho.

Com uma compra autorizada, a primeira página volta após uma outra tarefa. Em modo de avisos, volta após duas. O intervalo mínimo de sete segundos por consulta, as pausas de conexão e a fila das demais páginas continuam valendo. O mercado aberto pausa a coleta. Não há medição de velocidade de outra extensão nem garantia de vencer uma disputa.
