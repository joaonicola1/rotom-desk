[← Rotom Desk](../README.md)

# Uso no Chrome e no Hubzy Desktop

## Instalar no Chrome

1. Extraia o ZIP da extensão. Se baixou o código completo, use apenas a pasta `extension/`.
2. Em `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e escolha a pasta que contém `manifest.json`.
3. Abra o jogo em [pokeidle.io/app](https://pokeidle.io/app). Depois de entrar, procure os quatro atalhos acima de Automações. Para testar o Guia sem conta, use o ícone da extensão e **Abrir guia em outra aba**.
4. Mantenha apenas uma aba do jogo coletando por perfil. Evite duas instalações simultâneas. Uma instalação da loja pode ter outro ID e outro histórico.

## Instalar ou atualizar no Hubzy

Conheça o [monitor de desempenho da versão 3.2](#desempenho-no-hubzy-32) e a [Feira real em Coins](#feira-real-em-coins). Comece pela [Central de comando](#central-de-comando). Veja também [Evolução e competição](#evolução-e-competição), [Economia e patrimônio](#economia-e-patrimônio), [Relatório diário](#relatório-diário), [Gestor de coleção](#gestor-de-coleção), [Montar time e torneios](#montar-time-no-hubzy-25), [Farm inteligente e Radar de itens em Gemas](farm-e-itens.md), [Farm, PvP e descartes no radar de upgrades](sniper-hubzy.md#radar-de-upgrades), [Meu mercado e revenda](meu-mercado.md) e [velocidade e histórico do sniper de PvP](sniper-hubzy.md#velocidade-de-detecção).

1. Extraia o ZIP em uma pasta permanente. No Hubzy, abra **Extensões** e selecione a opção de carregar uma extensão local.
2. Escolha a pasta que contém o arquivo `manifest.json`. O pacote com compras e piloto é gerado por `python3 scripts/build_hubzy.py`. Extraia o ZIP de sufixo `Hubzy`. A pasta [extension](../extension/) corresponde à edição comum.
3. Ative a extensão na sessão usada para o PokéIdle e recarregue a página do jogo. A barra aparece acima de **Automações**.
4. Abra uma ferramenta por vez. **Esc** recolhe o painel aberto. No ícone da extensão, escolha quais atalhos ficam visíveis e configure os avisos de Ultra Ball e Beast Ball.

Para atualizar uma instalação local, substitua os arquivos na mesma pasta. No Hubzy, abra **Extensões**, localize **Rotom Desk** e clique em **Recarregar**. Confira a versão ali. Recarregar só o jogo pode manter a lista de scripts da versão anterior.

Se estiver migrando de **Feira Lab, Shiny Swap e Top 2000 PvP**, preserve as pastas antigas até conferir os dados. Atualizar no mesmo caminho da Feira Lab ajuda a manter a carteira e os índices do perfil. Desative as outras duas extensões para evitar leitores duplicados. Uma instalação em outra pasta pode receber outro identificador. O pacote público começa sem históricos privados e não importa dados das demais extensões por conta própria.

## Desempenho no Hubzy 3.2

Abra **Guia → Início → Desempenho da Rotom** no fim da lista. A seção mostra quantos anúncios recentes e vendas estão em memória, quantas consultas usaram o catálogo recente e quantas vezes a extensão carregou o histórico de vendas. O navegador pode fornecer uma estimativa em MiB da memória JavaScript compartilhada com o jogo. O pico considera as amostras desta sessão. A estimativa não separa a Rotom das outras extensões nem mede a GPU. Se o navegador omitir a métrica, os demais contadores continuam disponíveis.

O catálogo recente aproveita a verificação inicial dos anúncios. A cada página salva, a extensão atualiza as ofertas correspondentes e descarta da visão rápida as que completaram duas horas. Acima de 12 mil anúncios recentes, a consulta recorre à base local completa para preservar a concorrência. Quando o volume diminui, a visão rápida volta a funcionar. Os filtros mais curtos do sniper e dos radares continuam valendo. Consultas de preços, catálogo de 24 horas e exportações continuam lendo os registros completos.

As quatro simulações e a carteira virtual usam o mesmo índice de preços. Fechar o painel suspende a atualização visual, mantendo os sorteios e vencimentos. Os dados de autorização e a confirmação de cada compra permanecem separados do catálogo. A atualização conserva as escolhas por treinador e não exige compartilhar os dados da conta.

## Guia

No Hubzy 3.6 e no Chrome 1.9, abra **Guia → Início** para encontrar as ferramentas por tarefa. O Hubzy reúne Visão geral, Time e PvP, Mercado, Automações e Simulações. A edição Chrome mostra as ferramentas disponíveis nessa versão. Em uma aba separada, o Guia começa por **Time**.

- Em janelas de pelo menos 720 px, use **↗** no cabeçalho de Feira, Bolas, PvP ou Guia para ampliar. Use **↙** para voltar à largura compacta.
- Na **Feira virtual**, abra **Coleta → Vendas** para consultar o histórico ou **Exportar** para baixar os dados. Em **Manual**, escolha **Simular**, **Vitrine** ou **Posições**.
- Em **Bolas → Estoque**, inicie a medição e alterne entre **Previsão** e **Sessão**. No **PvP mensal**, abrir **Partidas** mostra o controle do Tracker. Expanda o histórico para consultar. Voltar à projeção recolhe o histórico. A opção de monitorar em segundo plano tem controle próprio.
- Na **Central**, separe as decisões de hoje das análises de equipe e mercado. Na **Minha conta**, consulte o inventário ou abra **IA local** para conferir permissões. Em **Farm**, alterne entre **Medição**, **Comparar** e **Drops** sem trocar a hunt selecionada.
- No **Gestor de coleção**, toque no total de uma origem para filtrar. Toque novamente para remover a seleção. Em **Partidas PvP**, consulte os quintetos, o desempenho individual e as derrotas em seções próprias.
- Em **Meu mercado**, filtre os anúncios com concorrentes mais baratos. Em **Patrimônio**, **Anúncios** e **Vendas reais**, os filtros de pendências aparecem quando há fichas sem avaliação, concorrência abaixo do preço ou custos por informar.
- Busque por nome ou assunto, como “pedras”, “vitórias” ou “depot”. A busca aceita palavras sem acentos. Com um único resultado, Enter abre a ferramenta. A seta no cabeçalho volta à busca anterior.
- Marque a estrela para fixar um atalho. Se os três lugares estiverem ocupados, escolha qual substituir. Os favoritos ficam neste perfil do navegador. No Hubzy, a seleção inicial é Central, Farm e Sniper.
- Confira as operações em uso no cartão do treinador. Para ver as condições e parar uma operação, abra a ferramenta correspondente. Abrir o Guia não inicia compras nem lança bolas. Fechar o painel mantém as autorizações já configuradas.
- **Feira virtual** e as duas simulações usam carteiras fictícias. **Feira real em Coins**, **Compras e reposição** e as autorizações do **Sniper** podem gastar saldo do jogo no Hubzy. Os alertas de estoque do popup servem apenas para avisar.

<img src="img/inicio.png" width="360" alt="Guia com busca, favoritos e ferramentas por tarefa">

**Meu elenco** permite escolher até 12 espécies e 5 rivais. Busque por nome ou tipo e use as setas e Enter ou clique no resultado. Uma espécie marcada aparece acima da busca. Clique no × para removê-la. Alterne entre **Meu elenco** e **Rivais** e clique em **Salvar e ver time** ao terminar.

Na barra do jogo, **Importar equipe** inclui as espécies reconhecidas na equipe visível. **Só os meus** limita a lista à equipe e aos Pokémon da página aberta do depósito que a extensão consegue identificar. Abra os painéis antes da busca. Não percorremos o depósito automaticamente. A Pokédex completa também inclui espécies que você ainda não capturou. A aba separada usa os elencos salvos e o catálogo local.

<img src="img/seletor.png" width="360" alt="Busca por tipo Elétrico, com os Pokémon selecionados e o filtro de equipe visível">

No Hubzy, compare suas medições por objetivo em [Farm inteligente](farm-e-itens.md#farm-inteligente). Para consultar locais de caça e XP no jogo, use `/hunt`. A Rotom Desk não envia comandos ao chat.

**Time** escolhe até cinco integrantes desse elenco. Inclua até cinco espécies rivais para comparar tipos, conferir o posicionamento por alcance e rodar 200 duelos aproximados. A escalação não altera a equipe do jogo.

### Radar de mercado

Abra **Guia → Radar**. Os avisos usam as ofertas recebidas enquanto o jogo está conectado e a coleta global de anúncios está ligada em **Feira → Coleta**. **Abrir coleta** só leva até essa tela. Você também pode consultar e editar as regras na aba separada. Os avisos aparecem no jogo.

- **Alertas** aceita até 30 regras. Escolha o nome exato de um item ou espécie, ou **Qualquer Pokémon** com pelo menos um filtro. Para monitorar shiny ou P5, crie duas regras. Para exigir shiny e P5 no mesmo Pokémon, marque as duas opções em uma regra. Em **Filtros de Pokémon**, excluir Outland descarta também as ofertas sem origem confirmada.
- Informe o teto por unidade em Coins, Gemas ou ambos. Uma moeda em branco fica de fora da regra. Quando várias regras ativas se aplicam, vale o menor teto nessa moeda. A quantidade máxima limita a simulação de cada oferta. Criar ou testar um alerta não autoriza uma compra. Use **Testar** para conferir quantas ofertas do catálogo passariam e quanto custaria o melhor lote em cada moeda. Isso funciona até com uma regra pausada e não altera os avisos.
- **Catálogo** mostra os anúncios vistos nas últimas 24 horas, agrupados por nome e ordenados pela última leitura. Toque no nome para comparar as ofertas por moeda, marcar um anúncio ou preparar uma regra com os menores preços. **Marcados por mim** reúne favoritos locais. Toque em **Atualizar** para reler os dados locais. A disponibilidade pode ter mudado.
- **Atividade** guarda os últimos 30 avisos e 100 alterações de regras. A barra e o botão Radar destacam um novo aviso durante 15 segundos. Abra o aviso no Início ou toque no Radar destacado para ver a lista. Em **Alertas**, use **Pausar avisos** para suspender tudo ou **Pausar** para uma única regra.
- **Simular** calcula o custo da reposição em Coins. Informe saldo e reserva, marque os itens e confira preços e estoques. Se o estoque ficar abaixo do mínimo, o cálculo tenta completar a meta na ordem de bolas, poções e revives. O painel salva as metas e a reserva. Preencha à mão os estoques que não estiverem visíveis.

<img src="img/radar-catalogo.png" width="340" alt="Catálogo de demonstração da Leaf Stone com ofertas em Coins e Gemas e totais por lote">

Veja a [comparação funcional com o Rotom Sniper](referencia-sniper.md) e o roteiro da demonstração offline.

### Sniper de upgrades PvP no Hubzy

No Hubzy 2.5, abra **Guia → Sniper de upgrades PvP** para comparar o tabuleiro, receber avisos ou autorizar uma única tentativa em Coins ou Gemas. Cada moeda tem seu limite. Para acompanhar só Coins, deixe **Até (Gemas)** vazio. Veja [como configurar o sniper e cancelar a autorização](sniper-hubzy.md).

Na versão 3.6, **Buscar upgrades em 24 h** complementa a última hora. Clique em **Buscar no catálogo local** e depois em **Reconfirmar no RMT** na oferta desejada. Uma consulta manual pode abrir a vitrine e a ficha. As sugestões antigas e os avisos por vaga não autorizam compras. Veja os [critérios do sniper](sniper-hubzy.md).

Se o coletor parou por falta de espaço na versão anterior, abra **Sniper de upgrades PvP → Retomar coleta e histórico**. Confira antes as autorizações da Feira real e do PvP. Elas continuam valendo e podem executar compras assim que houver ofertas. O botão retoma somente a leitura e preserva os limites e as tentativas já consumidas.

### Radar de upgrades

No PokéIdle, abra **Guia → Radar de upgrades** ou **Radar → Upgrades**. Deixe a equipe visível e use **Ativar radar e coleta**. Este controle ativa as leituras públicas da Feira, incluindo as vendas. O Guia mostra quantas sugestões encontrou e atualiza o contador mesmo fechado. A coleta espera o fechamento do mercado do jogo. **Desligar radar** interrompe as sugestões deste treinador. Para parar a leitura compartilhada do perfil, use **Feira → Coleta**.

Em **Filtros e vagas**, escolha quem pode sair. A seleção inicial são os dois Pokémon de contato de menor nível ou os dois de menor nível se faltarem atacantes de contato. As escolhas são por espécie e ficam salvas por treinador. Confira se o tabuleiro usa os mesmos cinco da equipe visível. A configuração inicial busca Pokémon em Coins até 100 milhões, de nível 800 ou superior, IV total a partir de 100 e nota a partir de 3,5. O preço precisa caber no saldo atual e o nível não pode passar do treinador. O limite vale apenas para pesquisar. Nenhuma sugestão compra ou vende.

Os resultados consideram as leituras da última hora e descartam espécies já presentes. A troca deve aumentar a soma das coberturas de ataque e defesa sem reduzir o nível ou manter a soma e ganhar pelo menos 100 níveis. Primeiro vêm os maiores ganhos de cobertura e as menores perdas de tipos, depois o menor preço. Até oito espécies aparecem. Confira os tipos que entram e saem na ficha. Os níveis de PvP são comprimidos e os adversários variam. O saldo previsto não inclui a venda do antigo titular.

Ao iniciar e a cada nova venda pública coletada, o radar confere os anúncios com o histórico local. Se uma venda posterior à última leitura tiver o mesmo preço em Coins, espécie, nível, potência, nota, qualidade, seis IVs e demais atributos, o radar oculta o anúncio da lista e do contador. Outra oferta da mesma espécie ainda pode aparecer. Se o mercado voltar a mostrar o anúncio, o radar o reavalia. O histórico pode atrasar e não identifica o anúncio pelo número, por isso a correspondência é apenas um indício. O CSV serve só para estimar preços.

Em **Vendas do CSV oficial**, escolha a planilha da Tabela de preços do jogo filtrada por Pokémon em Coins, no formato brasileiro. Ela substitui a importação anterior e complementa o histórico local antes das primeiras vendas coletadas. O arquivo pode conter até 5.000 vendas. Só as últimas duas semanas contam para os preços. A estimativa de revenda usa o [avaliador](#avaliar-venda) e desconta 15% e um dia de pensão. Confira sempre no RMT se a oferta continua disponível.

### Montar time no Hubzy 2.5

Em **Guia → Time**, escolha **PvP**, **Amador**, **Showdown** ou **Elenco livre**. Cada modalidade competitiva tem seu próprio plano por treinador. O Elenco livre mantém o treino por espécies e rivais.

1. Em **Sniper de upgrades PvP**, leia a equipe para registrar o ranqueado. As partidas desta semana são atribuídas pelo horário da leitura, com possíveis lacunas. Não se soma desempenho de equipes diferentes.
2. No jogo, abra **Torneio** e a edição em que se inscreveu. Deixe a tela com a sua classificação e os titulares visível por alguns segundos. A Rotom guarda a última leitura. Repita ao mudar o tabuleiro, a inscrição ou a edição.
3. Abra **Editar tabuleiro** para incluir as reservas visíveis. O Guia usa os poderes exibidos pelo jogo na modalidade e pode perder opções se houver filtros. Em **Simular escalação**, teste trocas e use **Guardar no plano** para manter a simulação. O plano local não altera o tabuleiro, o Sniper ou a inscrição. Uma nova escalação ou edição invalida o plano anterior.
4. Em **Testar reforços da Feira**, defina moeda e teto de simulação. A comparação usa os titulares lidos, o saldo visível e ofertas abertas na última hora. Exige mais poder sem perda de tipos cobertos ou de quantidade de atacantes à distância. Fichas desconhecidas, com refino ou incompletas podem ficar de fora. Confira preços e disponibilidade no RMT. Não há botão de compra.

### Torneios e chances

O Amador ordena os inscritos por PR mensal e trava o time uma hora antes das lutas. O Showdown usa o ranqueado, limita o nível a 150 e tem restrições adicionais. Use um plano específico para comparar o banco de cada edição. Enquanto o jogo indicar que a equipe é herdada, mudanças no ranqueado podem afetar a inscrição.

A posição é provisória antes de fechar a chave. A simulação distribui as posições por espelhamento em uma chave de eliminação dupla com folgas para os primeiros colocados, cruzamentos invertidos na repescagem e final única. O controle de vitória por partida começa em 50% como hipótese. As probabilidades de chegar à final e conquistar o título são condicionais a esse valor, constante em todas as partidas. Elas não são calibradas pela posição, pelo poder ou pelo aproveitamento do PvP. A chave real e os adversários podem diferir.

### Central de comando

Em **Guia → Início → Central de comando**, acompanhe sete decisões em uma única tela. Ela atualiza a cada minuto enquanto estiver aberta. Os links levam direto aos painéis detalhados.

- **Ganhos de hoje** usa o dia de Brasília. Soma farm líquido medido e lucro das vendas com custo conhecido. A pensão é debitada em Coins mesmo quando a venda foi em Gemas. As carteiras virtuais e os itens ainda em estoque ficam fora do resultado.
- **Onde farmar** compara medições recentes com o mesmo bônus e bicicleta. Equilibra XP, Coins líquidos, capturas e drops por hora.
- **Quem evoluir** prioriza o projeto de evolução com maior ganho estimado no PvP. Confira o custo e os IVs no simulador.
- **Venda** lista apenas duplicatas que o Gestor recomenda conferir. Se faltarem leituras, atualize-as antes de decidir.
- **Upgrade** prefere uma reserva que melhore o time. Para reforços pagos, aplica o ganho mínimo configurado no sniper ou 15% quando ausente. Usa preços recentes e sinaliza amostra insuficiente.
- **Torneios** mostra uma indicação por inscrição lida. As oportunidades de cada modalidade são independentes. Nenhum gasto ou troca é executado.
- **Automações** reúne o estado da coleta, da reposição, do sniper e dos demais monitores. A abertura da Central não ativa compras nem altera permissões de IA.

### Evolução e competição

No **Guia → Início → Evolução e competição**, selecione o exemplar, a espécie de destino e o objetivo, PvP ou farm. As [relações entre espécies da PokéAPI](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species.csv) indicam possíveis evoluções diretas. Confirme a disponibilidade e os requisitos no jogo. Para testar só o refino, escolha **Só refinar**.

Informe os gastos com pedra e demais custos da evolução em Coins. Confira os seis IVs, distribuídos inicialmente pela média do IV total. Preencha o refino atual e o adicional por atributo. O custo usa a [regra do PokéIdle](https://pokeidle.io/shared/refino-stats.mjs) de 500 vezes a diferença dos cubos dos níveis de cada atributo. A projeção preserva nível, potência, brilho e qualidade e desconsidera extras como Z-Move. O comparativo procura no catálogo recente a oferta aberta mais barata da espécie que atinge o poder projetado, cabe no saldo e respeita o nível do treinador. Confira a ficha no jogo antes de tomar uma decisão.

**Partidas** usa as consultas já feitas pelo painel de PvP. Agrupa por quinteto de espécies e mostra vitórias, derrotas, saldo de PR, adversários e tipos de golpe com maior dano recebido nas derrotas. Não há garantia de cobertura de todas as partidas. Sem quintetos confirmados, aparecem as estimativas diárias baseadas na leitura do tabuleiro.

**Guia → Início → Partidas PvP** exibe o desempenho individual do último quinteto com dados completos da consulta mais recente. Abra **PvP → Partidas recentes** para carregar os dados do Tracker. Em seguida, volte a Partidas PvP e use **Atualizar**. Cada barra indica a participação no dano total causado pelo time. Confira também o dano recebido, os abates e em quantas lutas cada integrante sobreviveu. A amostra individual fica disponível na memória da aba por até uma hora. Ela pode ser menor que o histórico de sete dias.

Quando o editor do PvP exibiu as mesmas cinco espécies nas últimas 24 horas, **Casas na última leitura** mostra as posições com data e hora. O histórico agrupa as partidas por espécies, independentemente das casas. Uma mudança de posição não cria um novo placar.

Em **Torneios**, confira a formação e os reservas em cada modalidade que você abriu. O Guia prioriza uma troca sem compra e só mostra uma oferta se o ganho de poder superar o da troca. Considera as regras de cada modalidade e filtra trocas que reduzam cobertura ou o número de atacantes à distância. Os limites do sniper, quando disponíveis, servem para a pesquisa. O painel não faz pedidos, alterações ou inscrições.

### Negociação e revenda

No Hubzy 3.6, abra **Guia → Mercado → Negociação e revenda**. A ferramenta usa a leitura pública existente. Não reserva saldo, compra, equipa o Exp. Share ou publica anúncios.

- **Radar** simula a compra do lote inteiro e a venda na outra moeda. A cada 90 segundos, com o radar, a coleta e o histórico ativos, reavalia as ofertas abertas vistas há menos de dois minutos. Verifique se o lote ainda pode ser negociado. A lista exibe até 20 sinais e 10 casos para revisão.
- **Câmbio** usa a razão das medianas de venda de até cinco itens de referência em 24 h. Exige ao menos três itens, cada um com cinco vendas por moeda em três minutos distintos. O próprio item em avaliação fica de fora. A simulação converte o gasto em Gemas pela maior referência e o recebimento pela menor. A faixa representa equivalência de valor entre moedas do jogo. Uma segunda negociação para voltar à moeda inicial teria outra taxa.
- **Saída** exige cinco vendas comparáveis em sete dias, a última em até 72 h. Usa o menor entre o primeiro quartil e uma unidade abaixo da concorrência observada. Desconta comissão inteira e uma diária de pensão de 100 mil Coins por Pokémon. A margem mínima é 15%. Dados fracos e margens de 200% ou mais ficam em revisão.
- **Treino e Exp. Share** simula a revenda na mesma moeda em um nível maior, limitado pelo nível do treinador. Preencha horas e custo total em Coins, incluindo o que você deixaria de ganhar por tirar outro Pokémon do treino. A estimativa pressupõe os mesmos atributos. Confira a ficha depois de treinar.
- **Sinais dos últimos 7 dias** acompanha até 100 cenários e busca uma venda compatível com a saída projetada após treino e retenção. Os indicadores de 24 e 72 horas consideram apenas sinais com tempo suficiente de observação. Lacunas na coleta podem ocultar vendas.
- **Diário** usa o código individual informado por você. Registre compra, evolução e custos em Coins, venda e revendas posteriores em ordem. Outra espécie com o mesmo código permite acompanhar uma evolução. Confira o resultado estimado e o preço de equilíbrio.
- **Pós-venda e Revendedores** aceitam o CSV de Pokémon da Tabela de preços em português. Reimporte para atualizar. A extensão compara vendedor, comprador e atributos. Negócios com nível crescente podem indicar treino. O CSV não contém o código individual, então confirme o exemplar na ficha. O resultado do comprador considera uma diária e o câmbio do momento da análise, sem custo do treino.
- **Recibos de compra** ficam no Diário. Abra a ficha de uma compra no **Histórico de compras** do RMT. A Rotom tenta relacionar preço, moeda, data, espécie e nível com a identidade dessa ficha. Na seleção para venda, abra **Ver ficha** antes de escolher o Pokémon se o jogo não exibir o código diretamente. O vínculo com a opção do seletor dura dois minutos e se perde quando a linha muda.
- Ao selecionar um Pokémon para o RMT, o Guia procura uma ficha única. Ao reconhecer o botão **Publicar anúncio**, pede confirmação e avisa sobre valor abaixo do primeiro quartil ou do equilíbrio de uma possível compra no diário. Com o mesmo código, o cálculo usa a compra reconhecida mesmo após treino e soma os custos de evolução informados no diário. A estimativa de ganho ou perda considera uma diária e, quando necessário, câmbio conservador. Divergências entre recibo e diário exigem revisão. A indicação **Possível** por nome e nível é apenas uma hipótese. Sem ficha, moeda ou preço inequívocos, confira manualmente. O aviso depende dos textos em português e dos controles reconhecidos do jogo.

### Feira real em Coins

No **Guia → Início → Feira real em Coins** do Hubzy, escolha o limite e as categorias. A compra começa desligada. O teste permite uma tentativa de até 300 mil ou 1 milhão de Coins ou um limite total de 5 milhões com até 1 milhão por lote. Confira o treinador e os valores antes de autorizar. O RMT pode concluir a compra imediatamente. Para encerrar, use **Desligar Feira real** no mesmo painel.

- Na versão 3.9.1, **Aguardando resultado** soma as reservas do limite. A Feira observa por até 12 segundos a janela de sorteio do RMT. Confere treinador, anúncio, produto, quantidade e preço em Coins. Uma entrega integral confirmada passa a contar como gasto. Se o jogo confirmar a derrota sem cobrança, o valor volta ao limite da rodada ativa de 5 milhões. O mesmo anúncio continua excluído. Uma rodada encerrada ou uma tentativa única permanece desligada.
- Para pedidos enviados sem resultado, inclusive em versões anteriores, o valor continua reservado. Confira o RMT antes de abrir **Histórico do teste → Revisar pedido** na rodada ativa de 5 milhões. Escolha **Recebi o lote inteiro** ou **Perdi e não paguei** e confira o efeito antes de confirmar. Uma derrota libera o valor para outras compras automáticas. A revisão fica registrada e não pode ser repetida. Em caso de dúvida ou entrega parcial, mantenha a reserva. Sumir da vitrine, mudar o saldo ou faltar um recibo não comprova derrota.
- Se o PokéIdle pedir uma verificação humana, a Feira suspende a busca, limpa a fila e aguarda novas ofertas depois que o jogo liberar as ações. A extensão não responde à verificação.
- Na versão 3.9, com itens autorizados e o jogo visível, a Feira lê o resumo dos menores preços. Uma queda, uma nova oferta ou um preço baixo em relação às vendas dos últimos sete dias pode antecipar a consulta do item. A fila guarda até 24 sinais por menos de dois minutos. O primeiro detalhe pode ocupar a próxima consulta disponível. Os alertas de Gemas, quando ligados, têm prioridade menor. O resumo só seleciona leituras. Lotes no mesmo preço mínimo podem passar despercebidos.
- A fila de até 48 anúncios completos analisa primeiro os já liberados. Entre lotes elegíveis, o ganho líquido estimado recebe peso adicional de 25% para giro alto e até 20% conforme a leitura se aproxima do vencimento. Esses pesos servem para ordenar a fila. A margem mínima continua em 15%.
- Para um lote com margem e em retenção, a Feira pode abrir a vitrine até 1,5 segundo antes da liberação prevista. O jogo precisa liberar o botão. A Rotom refaz as contas com os dados locais atuais, confere o anúncio, o saldo e a autorização antes de confirmar. Se a margem cair ou houver interrupção, o lote pode ser descartado.
- A Feira reage ao fechamento da janela do jogo e à conclusão da compra anterior. Se a reposição ou o PvP tiver prioridade, a Feira volta a verificar a disponibilidade local em intervalos de 80 a 320 ms. O jogo ainda controla a retenção, os sorteios e o tempo de resposta.
- A Feira recalcula preços com as vendas e ofertas concorrentes da mesma categoria, nome e moeda. Cada leitura vale por menos de dois minutos. A fila pode retomar um lote enquanto aguarda acesso ao mercado. Depois que a conferência desse lote começa no RMT, a fila não repete a tentativa.
- **Triagem e esperas da sessão** mostra quantos resumos vieram, quantos itens tinham preço, o tempo entre o sinal e a última página de detalhes e as aberturas antecipadas. O histórico do teste registra a detecção local do lote, a duração da análise final e o envio quando ocorrer. A abertura pode ter tempo negativo em relação à liberação prevista. **Sorteios e entregas** mostra os tempos até o resultado e a entrega quando o jogo confirma cada evento.
- Na mesma seção, a primeira espera de cada lote aparece em **tela**, **PvP** ou **outra compra**. **Retomados** conta lotes que chegaram à conferência depois de esperar. **Fila cheia** conta entradas recusadas por falta de espaço. **Expirados** conta leituras vencidas na fila. Confira os pedidos no histórico do teste e as entregas no jogo.
- No Hubzy 3.8.1, **Ignorado sem envio** indica que a oferta mudou antes de abrir a confirmação ou que a Feira conseguiu fechar a própria confirmação sem enviar o pedido. O histórico registra o motivo, a hora e o código do anúncio. Esse lote não consome o limite e fica fora das próximas buscas do mesmo teste, inclusive após recarregar. No plano de 5 milhões, a Feira continua procurando outros lotes. Nos planos de tentativa única, a tentativa termina.
- Se a confirmação ficar aberta, a sessão mudar durante a confirmação ou o envio ficar incerto, a Feira interrompe as compras. Confira **Sorteios e entregas** e o **Histórico de compras** do RMT antes de tomar outra decisão. Uma atualização da extensão mantém os testes encerrados desligados. Ao iniciar uma nova autorização, o painel preserva os últimos 20 registros do teste anterior.
- A autorização persiste para o mesmo treinador após recarregar. A Feira exige jogo visível e conectado, Radar, coleta e histórico ativos. Usa somente novas leituras em Coins e espera os menus ficarem livres. A simulação, a reposição e o sniper de PvP têm controles próprios.
- O cálculo exige pelo menos 15% de ganho estimado após comissão e um dia de pensão para Pokémon, com giro e confiança médios ou altos. A extensão verifica o lote inteiro, o preço, a moeda e o vendedor na vitrine. Para Pokémon também exige ficha verificável e poder compatível. Não usa Gemas.
- O teto vale para gastos com compras nesta rodada. O jogo não bloqueia o dinheiro antecipadamente. O limite disponível diminui antes da confirmação e não aumenta com revendas. Uma tentativa interrompida pode bloquear a autorização para evitar repetições. Confira a entrega no jogo antes de anunciar. A pensão e a comissão da futura revenda não fazem parte do orçamento de compra.
- **A revenda é manual.** O preço sugerido é por unidade. Confira o mercado e a pensão antes de publicar. Um pedido enviado não comprova a entrega ou o lucro. Não há garantia de liquidez.

### Economia e patrimônio

Em **Guia → Início → Feira em Gemas**, há duas carteiras de teste independentes da Feira original. Com a coleta e o histórico ativos, a extensão consulta os dados locais aproximadamente a cada 90 segundos. Abra **Ofertas com margem** para conferir também oportunidades acima do teto virtual. Cada carteira pode ser pausada e reiniciada separadamente. A de Gemas começa com 60 e admite até 20 por lote. A de Coins começa com 5 milhões e admite até 1 milhão por lote. Ambas têm três vagas, sem repetir espécie ou item em estoque.

Para entrar na simulação, uma oferta precisa de leitura nos últimos dois minutos, margem de pelo menos 15% sobre o custo, giro e confiança médios ou altos. O alvo usa o quartil inferior das vendas comparáveis e respeita os concorrentes. A simulação supõe que você conseguiu a oferta. Para sair, exige vendas públicas compatíveis a partir de dois minutos depois, pelo alvo ou mais, até cobrir o lote. O resultado usa o alvo. Não há prova de que seu anúncio seria escolhido. Pokémon têm um dia de pensão. A despesa fica em Coins, inclusive na carteira de Gemas. Se passar o dia sem venda, o capital fica preso até reiniciar a carteira. Nenhuma das duas carteiras envia ordens.

Em **Economia e patrimônio**, consulte a cotação de cada ficha lida. São dois cenários alternativos de saldo mais bens a preços brutos medianos. Não some as duas avaliações do mesmo bem. Quando faltam vendas, a ficha mostra, se disponíveis, a última venda comparável e o menor preço pedido por unidade em anúncios abertos nas últimas duas horas. As referências sem mediana ficam fora do patrimônio estimado. Fichas incompletas, itens sem amostra e restrições de venda limitam os totais. Verifique no jogo se os itens estão vinculados à conta.

Use **Meu mercado → Ler meu RMT** para atualizar anúncios e vendas da primeira página. O Guia avisa se detectar concorrentes abertos mais baratos com leitura recente. O reajuste sugerido se limita à faixa entre o primeiro quartil e a mediana. O prazo estima quanto tempo levaria para absorver os lotes mais baratos e o seu, pelo ritmo das últimas 24 horas. Ele depende da coleta e da estabilidade da demanda.

Em **Vendas reais**, informe o custo do lote na moeda da venda e, para Pokémon, a pensão paga em Coins. Use zero somente se não houve gasto. O lucro desconta esses valores e a comissão estimada do jogo. Lotes pendentes ficam fora do total. Se a aquisição foi em outra moeda, deixe o custo pendente. A extensão não inventa uma taxa de câmbio.

### Relatório diário

Em **Guia → Início → Relatório diário**, escolha hoje, ontem, a última hora, 8 horas, 24 horas ou um intervalo personalizado dos últimos sete dias. Os horários seguem Brasília. O início entra na consulta, o minuto final fica de fora. O painel atualiza a cada 30 segundos enquanto a simulação está fechada. Use **Atualizar** para refazer a leitura.

- **Farm por hunt** soma XP do treinador e do Pokémon, abates, capturas, drops, Coins e consumo. O tempo medido soma os intervalos válidos e cada intervalo entra no minuto do abate final. Se faltar preço de consumo, o líquido fica indisponível. A série por minuto começa na instalação da v2.7. As médias antigas continuam em Farm inteligente.
- **PvP** agrupa partidas da janela pelas formações lidas. Um time que saiu e voltou soma os dois períodos. Vitórias, taxa de vitória e PR usam partidas observadas. O painel sinaliza cobertura parcial e separa jogos sem equipe atribuída. Releia o tabuleiro no Sniper depois de cada troca.
- **Oportunidades passadas** ordena por ganho percentual estimado. A lista considera os últimos 40 avisos com pelo menos dois minutos, sem retenção vigente, e as últimas 20 tentativas registradas. Exclui confirmações enviadas que constam no histórico. Um aviso antigo pode continuar disponível. Não há confirmação de perda ou venda. Registros antigos sem ganho medido ficam no fim.
- **Estado atual** mostra o sinal do sniper por moeda, as inscrições observadas, a equipe, a Coleção e o Depot. Esses retratos são atuais mesmo ao consultar uma janela passada. O sinal é atualizado aproximadamente a cada 20 segundos e vence em 90 segundos. Após dois minutos sem receber fichas automáticas de uma moeda, o diagnóstico avisa. Leia o Depot, as inscrições e o PvP para atualizar os dados.
- **Simular investimento** usa o menor entre o orçamento digitado e o saldo da moeda, com saldo lido há menos de 15 minutos. Compara trocas individuais em PvP, Amador, Showdown ou Mundial. Exige cinco titulares lidos há menos de 24 horas, uma equipe ainda editável e ofertas abertas vistas há menos de 15 minutos. O cálculo prioriza o maior ganho de poder preservando a cobertura anterior e o número de atacantes à distância. Passivas, mudanças de preço e vendas recentes podem mudar o resultado. A simulação não altera contas, anúncios, planos ou limites de compra.

O painel local funciona sem IA. Para uma consulta opcional, veja [vínculo e permissões por treinador](../mcp/README.md#resumo-pessoal-opcional).

### Gestor de coleção

1. No Centro Pokémon, abra **Depot** e visite as abas **Depot** e **Coleção** por alguns segundos, sem filtros. A Rotom separa a equipe de farm dos Pokémon guardados. Uma aba vazia confirmada mostra zero. O traço indica que falta a leitura.
2. No **Sniper de upgrades PvP**, use **Atualizar equipe do PvP**. Em **Torneio**, abra cada inscrição. Repita ao mudar uma formação. Só as edições já abertas entram na análise.
3. Abra **Guia → Início → Gestor de coleção**. Selecione a origem e a função, ou busque a espécie. **Leituras e proteção** mostra os horários. **Atualizar** lê as fichas visíveis sem viajar nem abrir abas.
4. Em **Definir plano**, escolha **Proteger**, **Reservar** ou **Planejar evolução**. Volte a **Classificação automática** para retirar a escolha. O plano segue a combinação de espécie, shiny, potência, IV total, qualidade e nota no perfil desse treinador. O nível pode mudar. Alterar esses atributos ou evoluir a espécie pode exigir marcar o plano novamente. Fichas iguais não podem ser separadas com segurança.

O Guia identifica titulares pelo farm, pelo ranqueado e pelas inscrições lidas. Se o nível salvo em uma formação não corresponder a nenhuma ficha atual, todas as cópias daquela espécie ficam protegidas e o Guia indica qual formação conferir. Também preserva planos locais, espécies de formações recentes, exemplares únicos, especiais e com Exp. Share identificado. IV total a partir de 150 ou potência de pelo menos 4 com qualidade a partir de 1,5 sugerem avaliar evolução. Confira se a espécie ainda pode evoluir.

**Saídas** mostra sugestões para revisão manual. Só entra uma duplicata com outra cópia de nota maior, nível, potência, IV total e qualidade iguais ou melhores. A triagem de venda exige nível 50 e nota 3,5. A de descarte exige nota abaixo de 2,5, IV abaixo de 120, potência até 2 e qualidade abaixo de 1,5. Leituras incompletas ou com 24 horas de idade suspendem as sugestões. As regras do jogo, passivas, IVs individuais, formações não lidas e seus planos pessoais ainda precisam ser conferidos.

Ao reconhecer a escolha manual de um Pokémon para anúncio no RMT ou o envio ao Depot, a Rotom pede confirmação. Cancelar interrompe aquele clique. Prosseguir deixa o jogo processar a ação solicitada. O Gestor não cria anúncios nem altera a Auto Venda de capturas. A proteção depende dos controles visíveis reconhecidos e não cobre a venda direta do Depot ao NPC, outras sessões ou ações externas à interface.

### Minha conta

No Hubzy 2.5, abra **Guia → Início → Minha conta**. A extensão registra o último saldo visível de cada hora por até sete dias. A variação compara a leitura mais recente com a primeira disponível e inclui gastos e receitas de todas as atividades. Coins e Gemas ficam separados.

- Para registrar a **Mochila** ou o **Depósito**, abra cada tela no jogo por alguns segundos. Confira a data da leitura. O inventário é parcial e o mesmo consumível pode aparecer na mochila e no consumo. Para ver os anúncios, use **Ler meu RMT** em **Meu mercado**. Os preços brutos ficam fora do saldo.
- Após salvar uma formação no jogo, use **Atualizar equipe do PvP** no Sniper. A leitura dos cinco inicia a medição. Repetir a leitura com os mesmos exemplares mantém o período. A troca de um exemplar inicia outro período, mesmo se a espécie for igual. Salve também a referência de avisos do Sniper.
- O painel conta vitórias, derrotas e variação de PR nas partidas disponíveis na semana. A atribuição por horário é estimada. O histórico pode ter lacunas e não confirma o time de cada partida. Confira a coleta em **PvP mensal**.
- O controle de [compartilhamento com IA](../mcp/README.md) começa desligado por treinador. O cliente precisa estar vinculado ao treinador no servidor local. O relatório estratégico exige uma segunda permissão. Desmarcar o resumo desativa ambas.

## Compras automáticas no Hubzy

Abra **Guia → Compras** na versão do Hubzy. Os dois modos começam desligados e usam saldo do jogo. Para apenas calcular custos, use **Radar → Simular**.

<img src="img/compras-hubzy.png" width="340" alt="Compras no Hubzy com atalhos para reposição contínua, RMT e simulação">

#### Reposição contínua

1. Selecione **Reposição contínua**. Marque as categorias desejadas e escolha uma bola, uma poção e/ou um revive.
2. Em cada categoria, defina **Mínimo** e **Completar até**. Com mínimo de 200 e alvo de 1.000, a Rotom espera se houver 200. Com 199, pede 801. Selecione **Ativar reposição** uma vez. Confira se algum outro comprador está ligado antes de ativar.
3. Feche o Guia se quiser. O atalho do Guia indica que a reposição está ativa. Para desligar, abra **Guia → Compras → Desligar reposição**. A tecla **Esc** pode fechar janelas do jogo sem desligar a reposição. Para editar, desligue e reabra a configuração.

<img src="img/reposicao-hubzy.png" width="340" alt="Exemplo de mínimos e quantidades finais para Ultra Ball, Golden Potion e Max Revive">

Com **Reposição em fila**, feche a janela do jogo que você abriu. A Rotom confere o estoque novamente no próximo ciclo. Se outra sessão estiver com a conta, as compras aguardam.

O Market pode abrir automaticamente. A Rotom usa o preço em Coins da loja, sem reserva de saldo nem teto de gasto. A reserva do simulador vale só para a simulação. A Rotom aguarda saldo suficiente para o lote, confere os estoques da loja e das automações e espera o estoque aumentar antes de repetir o pedido. Lotes maiores que 9.999 unidades são divididos. Se a loja estiver aberta por você, feche-a para liberar a reposição. Use o jogo em português com os estoques e saldo disponíveis.

A reposição continua em segundo plano enquanto a página roda, sem prazo. Se o sistema suspender a página, as verificações também ficam suspensas. Uma desconexão temporária pausa as compras. Ao recarregar ou reabrir o jogo no mesmo perfil, a reposição retoma assim que o treinador aparece, mesmo com o Guia fechado. Cada treinador tem sua própria configuração. A primeira ativação é manual, inclusive para quem tinha apenas quantidades salvas na versão anterior. Se um pedido estiver pendente, a Rotom aguarda o aumento do estoque antes de repetir a compra daquele item. Desligar vale também para as outras abas e preserva as quantidades. Desligar não desfaz um pedido enviado.

#### Comprar no RMT

Escolha o nome exato, a moeda, o preço máximo por unidade e a quantidade. Também é possível abrir um alerta ou uma oferta do catálogo. Informe a reserva ou escolha **Sem reserva**. O orçamento total é opcional em **Mais limites**. Selecione **Revisar compra**, confira o pedido, marque a autorização e toque em **Ativar compra real**. Mudanças no pedido ou redução do saldo exigem nova revisão.

Abra a lista de Pokémon ou as ofertas do item na moeda escolhida. A Rotom procura a oferta compatível mais barata nessa tela e tenta atualizar a lista a cada 15 segundos, respeitando a espera do jogo. Valem os menores limites das regras ativas compatíveis. Regras que excluem Outland ficam apenas nos alertas. Anúncios em retenção, leilões, ofertas próprias e fichas incompletas ficam de fora.

Cada ativação no RMT vale para uma tentativa em até 15 minutos. Esc ou recarregar a página encerra essa busca. Ocultar a página, perder a conexão, mudar as regras ou pausar os avisos encerra a busca. Confira o resultado no jogo, inclusive em caso de sorteio.

### Avaliar venda

1. Em **Guia → Preços → Avaliar venda**, selecione uma espécie visível na equipe ou no depósito, ou um item do bolso aberto da mochila. Se trocou de página, pressione **Atualizar**. Também dá para pesquisar pelo nome exato, incluindo a variante.
2. Ao escolher um Pokémon, o Guia preenche nível, potência, IV total, qualidade e nota quando consegue ler esses dados na ficha visível. Confira os valores e a indicação de shiny. Em **Nota, IVs e melhorias**, complete o que souber. Deixe em branco os atributos desconhecidos. Para itens, informe quantas unidades deseja vender.
3. Selecione **Avaliar em Coins e Gemas**. As duas colunas usam históricos independentes. **Ver vendas** traz até oito exemplos por moeda. Os anúncios vistos nas últimas 24 horas ficam separados das vendas.
4. Clique em um preço da coluna para calcular o líquido. Em **Simular meu preço**, experimente outro valor, ajuste os dias de pensão e informe o custo por unidade se quiser calcular o lucro. Ao trocar de moeda, informe o custo novamente. A pensão sai em Coins mesmo quando a venda é em Gemas.

<img src="img/avaliador.png" width="360" alt="Avaliação de quatro Leaf Stones com preços unitários em Coins e Gemas, usando dados fictícios">

A venda rápida, a referência e o preço para quem pode esperar correspondem aos três quartis das vendas comparáveis. A projeção usa a faixa observada e não garante prazo. Com uma ficha parcial, confira os exemplos antes de anunciar. Um aviso aparece se o preço ficar abaixo do primeiro quartil e mais de 20% abaixo da referência. A ferramenta não altera anúncios nem movimenta moedas.

Se aparecer **Amostra insuficiente**, confira os filtros e a coleta. Com três ou quatro vendas, o painel pode mostrar a mediana observada sem recomendar preço. **Fichas próximas** mostra até três vendas da mesma forma e potência fora das tolerâncias normais. Use **Simular este valor** para calcular o líquido de um exemplo. Os dados de Gemas começam a se acumular ao carregar a nova versão com a coleta ligada. Veja os [critérios do avaliador](modelo.md#avaliador-de-venda).

### Histórico

**Preços → Histórico** compara as vendas coletadas dos últimos 14 dias em Coins ou Gemas e os anúncios vistos em 24 horas na moeda escolhida. A mediana inclui todas as potências e todos os níveis que passam no filtro. Use a Feira para modelar atributos. Use **Criar alerta** para levar o nome, a moeda e os filtros ao Radar. Para descontar comissão, custo e pensão, abra **Calcular lucro de uma venda**. Em Gemas o simulador mantém a pensão separada em Coins.

<img src="img/precos.png" width="340" alt="Histórico de vendas">

## Feira

Na **Carteira**, o campo **Sorteios recentes** resume os sorteios dos últimos 200 eventos da simulação. Compras diretas e reservas sem resultado ficam de fora. O valor projetado para o estoque só entra no lucro realizado quando uma revenda virtual é confirmada.

| Aba | O que acompanhar |
| --- | --- |
| Carteira | Saldo virtual, valor reservado, posições e resultado depois dos custos |
| Teste | Comparação de quatro estratégias com capital e sorteios equivalentes |
| Coleta | Anúncios, vendas concluídas em Coins e Gemas, horário, duplicações e lacunas |
| Manual | Simulação isolada por espécie, atributos, preço e dias de pensão |
| Ajustes | Margem da carteira original, participantes e quantidade de itens |

Na primeira atualização para a versão 1.1.1, o painel recupera a coleta de vendas registrada como ativa no histórico antigo quando falta a preferência separada. Uma escolha explícita de desligar permanece desligada. Em perfis novos, a coleta começa desligada.

Para iniciar a leitura, marque **Coleta global de anúncios** e **Vendas de Pokémon e itens**. Mantenha a sessão conectada com a Comunidade e a tabela de preços fechadas. A barra pode ficar recolhida. As consultas são intercaladas, por isso as duas categorias não aparecem necessariamente ao mesmo tempo.

Se aparecer **aguardando intervalo**, o radar vai consultar a mesma página de novo. Ele respeita pelo menos sete segundos entre consultas. Uma leitura repetida não renova a autorização de compra. Se você pausar a coleta durante a gravação, a resposta pendente não será enviada ao sniper.

- **Exportar vendas** inclui negócios da tabela pública em Coins e Gemas. Leia a coluna `moeda` junto com `preco_total` e `preco_unitario`. Passe o mouse no nome de uma venda recente para ver o valor total e a data.
- **Anúncios e log** inclui observações e eventos de simulação. Não é uma lista de negócios fechados.
- Ocultar a ferramenta no popup mantém o trabalho em segundo plano. Para parar a coleta, desmarque os controles na aba Coleta. Para pausar novas entradas virtuais, use Ajustes.

O histórico público respeita limites de 30 dias, 20 mil vendas e 20 MB. O limite geral do coletor é de 50 MB. No Hubzy 3.5, perto do teto geral, a Rotom descarta primeiro anúncios públicos mais antigos que duas horas até se aproximar de 42 MiB. Perto do limite do histórico, mantém até 18 mil vendas recentes. Sem espaço para gravar, tenta de novo e preserva a preferência. Exporte periodicamente os dados públicos que quiser arquivar.

### Comparar estratégias

Em **Feira → Teste**, confira as carteiras de 5%, 10%, 15% e margem dinâmica. Cada uma começa com 90 milhões de Coins fictícios. A primeira leitura de anúncios em Coins com as duas coletas e a simulação habilitadas inicia a comparação. As reservas consomem saldo disponível, e o estoque fica imobilizado até uma saída simulada.

O lucro por hora divide o lucro de revendas pelo tempo corrido desde o início, incluindo pausas. O seletor detalha capital, reservas, perdas, tempo médio até a saída e proporção de compras revendidas. A primeira semana fica registrada e a coleta continua. Falhas de coleta podem deixar saídas sem evidência. Uma liderança com poucas vendas é inconclusiva.

A versão 1.2 preserva o saldo e as posições da carteira original. As saídas pendentes por sorteio de revenda foram substituídas pela demanda pública posterior à migração. Uma posição antiga de Pokémon sem ficha recuperável continua imobilizada. O saldo da carteira original fica fora da comparação.

### Simular o filtro de pedras

Em **Feira → Carteira → Pedras**, clique em **Rever reservas**. A comparação usa a margem atual e só considera as vendas concluídas e coletadas antes da reserva. O relatório distingue ganhos ou perdas projetados no estoque de resultados já realizados. A carteira e os sorteios permanecem como estavam.

A entrada exige cinco vendas em Coins nas seis horas anteriores, distribuídas em pelo menos três minutos diferentes, com uma venda na última hora. O preço de saída usa o menor entre a oferta concorrente mais barata e o primeiro quartil das medianas por minuto. O limite de compra já desconta 15% de comissão e respeita a margem selecionada. Com pouca cobertura, o filtro pode perder boas oportunidades.

O teste considera reservas registradas no histórico local. Ele não recria toda a vitrine nem prevê se outra compra teria sido feita com o saldo liberado. Para reservas antigas sem registro do preço concorrente, o teto exibido usa apenas as vendas. A comparação reavalia a primeira reserva e mantém o resultado posterior da posição correspondente.

## Bolas

Inicie uma medição quando as duas quantidades estiverem visíveis. Uma queda entra no consumo observado e um aumento entra na reposição. Se houve um gasto e uma reposição entre duas leituras, a extensão vê apenas a diferença. Períodos em segundo plano e lacunas longas não servem para calcular o ritmo contínuo.

A duração estimada divide o saldo pela taxa observada. Um traço indica que o ritmo ainda não permite estimar a autonomia. O monitor não seleciona nem arremessa bolas.

Em **Ritmo de consumo**, escolha a sessão, os últimos 15 minutos ou a última hora. A previsão aparece após três minutos ativos na janela escolhida, se houver consumo. Sessões anteriores mantêm seus totais. As janelas recentes acumulam dados a partir desta atualização.

Em **Planejar estoque**, escolha de 1 a 24 horas. A linha de reposição mostra quantas unidades faltam para o período escolhido, sem margem de segurança. A hora estimada usa Brasília. Com 950 Ultra Balls a 200 por hora, a autonomia é de 4 h 45 min e faltam 650 para completar 8 horas.

O ícone da extensão permite ajustar os limites de Ultra e Beast separadamente. Abra **Totais da sessão** para conferir gastos, reposições e o saldo fora da medição. Encerrar apaga a sessão atual. Use **Pausar** para guardar os totais.

### Top Catch

Em **Bolas → Top Catch**, abra **Limites da simulação** e confirme os valores. Novos treinadores começam com a meta de 10 espécies. Escolha outra meta ou Top 100 com folga. Configurações antigas mantêm a disputa pelo ranking. O padrão preserva 300 Ultra e limita a projeção a 100 por sessão e 20 por espécie. O treino com saldo fictício ignora o estoque e bloqueia o piloto. Clique em **Simular rota**. O jogo continua sob seu controle. As automações nativas de gasto de bolas continuam independentes.

O placar e a lista semanal são consultados a cada minuto enquanto a simulação está ativa. Só um ponto confirmado entra no placar. Leituras incompletas, de outra semana ou antigas suspendem a projeção. Os deslocamentos são hipotéticos. Uma trava de área ou de combate suspende a sugestão de troca. Os limites acompanham a queda de estoque de Ultra observada na sessão. Reposição e consumo simultâneos podem ocultar uso. Pause antes de iniciar uma nova sessão. Após recarregar, retome manualmente.

A rota considera áreas de uma espécie com nível liberado, números nacionais 1 a 1025, excluindo lendários e míticos. A chance usa a eficiência da Ultra informada pelo jogo e um degrau aproximado pela cadeia evolutiva. Não inclui bônus pessoais ou ajustes de formas. Para uma chance constante p em n tentativas independentes, a chance de um ponto é 1 − (1 − p)ⁿ. A projeção usa 768 cenários reproduzíveis e passa à próxima espécie após o limite. Com pelo menos três intervalos de abate em uma área ativa nos últimos 30 minutos, usa a mediana dos ritmos disponíveis para alvos sem medição e acrescenta 10 segundos de deslocamento por alvo. A chance até sábado mantém o corte atual. O tempo mediano considera somente os cenários de sucesso. Sem ritmo medido, a projeção considera apenas o orçamento. A média projetada não altera o placar.

A ordem privilegia a chance por bola. Se cada alvo tiver pelo menos três intervalos entre abates, a comparação considera o tempo médio medido, a espera de 10 segundos e XP como desempate. O histórico de velocidade é uma amostra da sessão e pode mudar ao trocar o time.

### Piloto automático do Hubzy

Disponível no pacote **Hubzy 1.7.0**. A edição para a Chrome Web Store e a demonstração continuam em simulação.

1. Entre numa hunt comum de uma espécie, deixe o mapa sem filtros e desligue os dois lançamentos automáticos de bolas do jogo. Mantenha mais de 300 Ultra Balls.
2. Abra **Bolas → Top Catch → Simular rota**. Aguarde a leitura do ranking, da lista semanal e do estoque. Simular não ativa o piloto.
3. Expanda **Piloto automático · Hubzy**. O botão **Iniciar piloto com Ultra reais** autoriza uma sessão. A partir daí o piloto pode abrir o mapa, trocar de região, selecionar a Ultra e gastar bolas na conta. Pode recolher a Rotom. A página do jogo precisa permanecer conectada e ativa.
4. Use **Parar** na barra da Rotom para interromper imediatamente novos comandos. Uma ação que o jogo já recebeu pode ser concluída. A parada manual mantém a hunt atual. Para parar também as consultas, pause a simulação.

O piloto tem limites próprios fixos. A simulação usa os valores editáveis do painel. O piloto preserva 300 Ultra e limita cada ativação a 500 lançamentos e cada espécie a 50. O gasto máximo é o menor valor entre 500 e o estoque inicial acima de 300. Não compra bolas, não usa Beast e não restaura a seleção anterior da bola. O piloto só considera a primeira captura semanal de cada espécie, em hunts simples compatíveis de Kanto a Paldea. Nunca confirma penalidades ou força o encerramento da sessão.

O quadro do alvo mostra o tempo médio restante **se houver captura antes do limite**, a probabilidade de sucesso e o tempo para esgotar o orçamento se todas as tentativas falharem. A estimativa usa até dez intervalos recentes entre lançamentos da espécie. Enquanto não houver três intervalos, usa o ritmo observado de abates na área, se disponível. O cálculo respeita a reserva, o limite total e o limite por espécie, inclui uma Ultra pendente uma única vez e desconsidera bônus. O tempo varia com o ritmo e não garante captura. O botão de parada também exibe a previsão com o painel recolhido.

O piloto acompanha a lista de captura e prioriza o alvo que desaparecerá primeiro. Usa o indicador de tempo do jogo e preserva uma margem de 650 ms. Para reconhecer outro alvo no mesmo botão, exige um novo abate e evidência de uma nova janela de captura. Enquanto a lista do jogo está oculta, botões antigos não contam como oportunidades. Mantém pelo menos 1,3 s entre lançamentos e aguarda a confirmação anterior.

**Alvos vistos** conta os alvos da espécie em foco identificados na lista de captura durante a ativação. **Ultra confirmadas** conta os resultados recebidos do jogo, incluindo tentativas sem sucesso. A diferença pode incluir alvos ainda disponíveis, expirados ou que desapareceram depois que outro deu o ponto. As contagens não representam todos os abates da hunt.

O piloto espera o resultado e a baixa de estoque de cada Ultra. Quando ocorre uma captura, precisa confirmar o ponto antes de prosseguir. Ao atingir 50 tentativas sem capturar, pula a espécie. Ao atingir uma meta fixa, retorna e encerra. No modo Top 100, ao chegar a cinco pontos acima do 100º, tenta voltar ao farm de origem e observa o corte. Se a margem diminuir, pode voltar a capturar dentro do mesmo orçamento. Ao atingir a reserva, o limite total ou esgotar os alvos, tenta voltar e encerra. O jogo pode bloquear uma troca e impedir o retorno.

Abrir a Pokédex ou a Feira mantém a captura na mesma hunt. A viagem espera o menu fechar. Leituras atrasadas de combate pausam os comandos por até 90 segundos. Se faltar a resposta de uma bola, o piloto só segue após confirmar o débito e o ponto ou conferir um novo abate e o estoque intacto em uma atualização do jogo. Mantém a tentativa no limite e não repete o lançamento no mesmo alvo. Após 75 segundos de resultado ambíguo, interrompe a sessão.

O piloto interrompe novas ações se houver intervenção manual nos controles acompanhados, mudança externa de saldo, dados divergentes, desconexão, troca de conta ou semana, falta de confirmação ou bloqueio persistente. Em uma interrupção de segurança, confira a hunt antes de reativar. Uma nova ativação inicia outro orçamento. O piloto não reinicia sozinho após recarregar. As últimas 40 decisões são armazenadas no perfil do treinador.

## PvP

Abra **PvP** na Rotom Desk com a tabela mensal do jogo fechada. O painel busca seu PR mensal e a vaga premiada 2.000 a cada cinco minutos. Cada leitura tem um horário próprio. Use **Atualizar** para antecipar a consulta. Se você abrir a tabela do jogo, a busca automática pausa para respeitar sua navegação.

Expanda **Partidas recentes** para ver as últimas 20 partidas registradas e o saldo da semana. O Tracker recebe o apelido do treinador e é consultado a cada minuto. A última partida e a última consulta podem ter horários diferentes. Para manter o ranking e o Tracker ativos com o painel recolhido, marque **Monitorar com o painel fechado**. Essa autorização fica salva por treinador. A coleta depende da sessão conectada e pode parar quando o navegador suspende a aba.

### Quando alcanço a vaga 2.000?

Escolha até 7 dias, até 3 dias ou as últimas 24 horas em **Ritmo em PR/dia**. O painel compara o avanço do seu PR mensal com o da última vaga premiada e estima quando você ficaria um ponto acima dela. Se a vantagem puder acabar antes do fechamento, a projeção sinaliza o risco. A premiação depende também dos requisitos de conta, time e partidas válidas.

O cálculo usa a diferença entre as leituras pareadas mais antiga e mais recente dividida pelos dias corridos, inclusive tempo offline. Exige três pares da mesma temporada ao longo de pelo menos seis horas. As leituras de cada par podem diferir em até cinco minutos. Se algum placar tiver mais de dez minutos, a estimativa pausa. Com menos de 12 pares, menos de um dia ou uma lacuna superior a seis horas, a projeção é marcada como frágil.

Por exemplo, com 999 PR e corte de 1.598, faltam 600 PR para superar a vaga. Se você ganhar 240 PR/dia e a vaga avançar 120, o ganho relativo será 120 PR/dia e a ultrapassagem levará cinco dias. Com dez dias até o fim, o ritmo mínimo seria 180 PR/dia. Se o corte cair, a projeção assume que fica estável. O ritmo pode mudar durante a reta final.

Em **Como interpretar**, compare também com um corte fixo. O Tracker usa janelas de 1, 6 e 24 horas. Uma janela parcial indica que a extensão não observou o período inteiro.

## Quando falta informação

| Sintoma | Primeira verificação |
| --- | --- |
| A barra não aparece | Confirme o perfil ativo, a URL do jogo e os atalhos habilitados. Verifique também o modo imersivo. |
| A tabela de vendas não cresce | Feche o mercado, confira a última leitura e consulte os erros e lacunas em Coleta. |
| Há anúncios, mas nenhum sinal | Verifique a moeda, a data da base, os atributos disponíveis e o número de comparáveis. |
| O PR está desatualizado | Feche a tabela mensal do jogo e clique em Atualizar na Rotom Desk. Após 10 min sem leitura, confira a conexão antes de usar as metas. |
| A simulação manual recusa uma espécie | Consulte os [critérios do modelo](modelo.md). A base de referência expira em sete dias. |
