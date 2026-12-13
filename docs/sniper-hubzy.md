# Sniper de upgrades do PvP · Hubzy 2.0

Em **Guia → Sniper de upgrades PvP**, use **Ler equipe do PvP**. A Rotom abre o tabuleiro por um instante e compara os cinco titulares dessa formação, inclusive os que estão na Coleção. As duas vagas de menor poder vêm marcadas. Confira a seleção antes de ativar.

- **Ativar só avisos** destaca ofertas no botão do Guia. Abra o sniper para ver preço, contagem da retenção, ganho, alcance e custo por ponto. A reposição de itens e o radar da equipe de caça têm controles próprios.
- **Permitir uma compra automática** exige apertar o botão de autorização. A primeira tentativa consome a autorização, mesmo se o pedido falhar. Confira o resultado em **RMT → Histórico de compras**. O sniper continua em **Só avisos**.
- **Cancelar compra e só avisar** revoga a autorização. **Desligar sniper** interrompe também o monitoramento. Esc durante a conferência cancela a autorização. Uma ação já enviada ao jogo não é desfeita.

A opção escolhida fica salva neste perfil, por treinador, inclusive após recarregar. Uma nova instalação começa desligada. Para comprar, mantenha o jogo conectado, a aba visível, a coleta da Feira ligada e os menus do jogo fechados. A reposição libera a loja antes de iniciar outro lote quando há uma oportunidade a até 21 segundos da liberação. Pedidos pendentes precisam terminar primeiro. Pode abrir o PvP e ajustar os filtros do RMT quando houver uma oportunidade. Interagir com o jogo durante a conferência interrompe o fluxo.

## Como comparar

O ganho percentual é a diferença entre o poder PvP do candidato e o do titular, dividida pela soma do poder dos cinco Pokémon atuais. O sniper exige cobertura de 18 tipos no ataque e na defesa segundo a tabela do Guia. O candidato precisa caber no saldo, no limite em Coins e no nível do treinador. Entre ofertas elegíveis observadas juntas, o menor custo em Coins por ponto de poder ganho tem prioridade. Não há previsão de vitória. Alcance, posição e passivas podem alterar o resultado.

Cada nova leitura da Feira vale por até dois minutos. A primeira página em Coins ganha prioridade sem encurtar o intervalo do coletor. O catálogo antigo não dispara compras. A coleta pode perder anúncios curtos. O cálculo local usa os mesmos dados do [servidor MCP](../mcp/README.md). Fichas sem estimativa confiável ficam de fora.

A preparação começa quando faltam até 18 segundos para a liberação ou assim que uma oferta já liberada aparece. O sniper relê o PvP. Trocar os titulares desliga a autorização na conferência. O jogo precisa mostrar o anúncio exato, ficha compatível, poder confirmado e compra liberada. Um observador acompanha a liberação do botão Comprar pelo próprio jogo. Se o cartão for recriado, a Rotom confere a ficha outra vez. O relógio sozinho nunca libera uma compra. A extensão verifica novamente moeda, valor, vendedor e saldo no diálogo. Se não houver confirmação, a oportunidade pode passar. A troca de titular e a venda de Pokémon continuam manuais.

Para verificar a implementação, rode `node --test tests/sniper.test.js`. Depois de gerar e extrair o ZIP de Hubzy, use `ROTOM_EXTENSION=/caminho/extraido node scripts/test_sniper.cjs` com Chrome e playwright-core. A simulação roda em perfil descartável sem conexão com o jogo.

## Velocidade de detecção

Em **Velocidade de detecção**, a mediana e o P90 medem o tempo do início da consulta até a análise, incluindo a resposta e a gravação local. O P90 indica o tempo em que 90% das análises terminaram. A frequência de consulta aparece separada. As estatísticas da primeira página de Pokémon em Coins usam até 60 amostras da sessão. Cada combinação de anúncio, preço e liberação conta uma vez nas últimas mil oportunidades distintas. A antecedência usa a hora de liberação informada pelo jogo e o relógio do aparelho.

Com uma compra autorizada, a primeira página volta após uma outra tarefa. Em modo de avisos, volta após duas. O intervalo mínimo de sete segundos por consulta, as pausas de conexão e a fila das demais páginas continuam valendo. Com o RMT aberto, a varredura automática aguarda para preservar os filtros. O sniper continua analisando as respostas das buscas manuais por Pokémon individuais em Coins. Uma página agrupada sem fichas ou uma vitrine parada não traz novos candidatos. Feche o RMT para permitir a conferência de uma oportunidade ainda válida. Na próxima consulta após a pausa, a primeira página em Coins tem prioridade e a fila anterior é preservada. Não há medição de velocidade de outra extensão nem garantia de vencer uma disputa.


## Histórico de oportunidades

Abra **Guia → Sniper de upgrades PvP → Histórico de oportunidades**. A Rotom guarda as últimas 20 oportunidades detectadas com a compra autorizada por treinador. Cada registro mostra a origem, a hora de detecção, a espécie, o anúncio, a vaga simulada, o preço e o desfecho. Uma ficha divergente, a troca de equipe, uma intervenção manual ou uma indisponibilidade podem impedir a tentativa. Um anúncio que nunca chegou à extensão fica fora do histórico.

As durações locais separam a espera, a releitura do PvP, a busca, a ficha, a liberação, a gravação da autorização e a confirmação. A consulta e a análise aparecem quando o coletor fornece esses horários. A reação mede da detecção do botão habilitado ao clique. **Enviada** indica que a Rotom acionou a confirmação. Verifique o resultado do servidor em **RMT → Histórico de compras**. Nenhuma entrada do histórico pode iniciar uma nova compra.
