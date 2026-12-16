![Rotom Desk para PokéIdle — a barra de mercado, captura e ranking sobre o jogo](docs/img/capa.png)

# Rotom Desk para PokéIdle

**Qual margem de revenda rende mais por hora? Quanto posso pagar por um Magneton? Quantas Ultra Balls faltam para oito horas? Quantos pontos faltam para o Top 2.000?** A Rotom Desk reúne essas decisões e um guia de times e preços acima das Automações do [PokéIdle](https://pokeidle.io/), no Chrome e no Hubzy Desktop.

[Experimentar offline](#experimente-em-um-minuto) · [Instalar](docs/uso.md) · [Privacidade](docs/privacidade.md) · [Arquitetura](docs/arquitetura.md) · [Modelo de preços](docs/modelo.md) · [Testes](#testes) · [Entregas](docs/fila.md)

Na **Rotom Desk 3.9.1 para Hubzy**, a [Feira real](docs/uso.md#feira-real-em-coins) separa entregas confirmadas, reservas e sorteios perdidos sem cobrança. Confira o resultado de pedidos antigos em **Revisar pedido**. Uma verificação humana pausa a fila.

Na **Rotom Desk 3.9 para Hubzy**, a [Feira real](docs/uso.md#feira-real-em-coins) acompanha os menores preços dos itens em uma única consulta, busca os lotes com desconto e pode abrir a vitrine até 1,5 segundo antes da liberação. O [sniper de Pokémon](docs/sniper-hubzy.md#velocidade-de-detecção) alterna anúncios recentes e mais baratos. O Guia separa os tempos de leitura, análise, envio e resultado. As autorizações existentes mantêm seus limites.

Na **Rotom Desk 3.8.2 para Hubzy**, a [Feira real](docs/uso.md#feira-real-em-coins) retoma a fila assim que a janela do jogo fecha e reavalia os lotes após uma disputa com a reposição ou o PvP. Em **Triagem e esperas da sessão**, veja quantos lotes voltaram para conferência, expiraram ou ficaram fora por falta de espaço.

No **Hubzy 3.8.1**, a [Feira real](docs/uso.md#feira-real-em-coins) mantém o teste de 5 milhões ativo quando consegue recusar um lote com segurança antes do envio. O histórico mostra o motivo e o anúncio fica fora das próximas buscas desse teste. Se houver dúvida sobre o envio, a Feira bloqueia novas compras.

No **Hubzy 3.8**, o [Sniper de upgrades](docs/sniper-hubzy.md) permite ampliar os avisos até 200 milhões de Coins sem mudar o teto de compra. Ganhos acima de 40% em uma vaga recebem destaque. O [Sniper de revenda](docs/sniper-hubzy.md#sniper-de-revenda) compara vendas reais e concorrentes e estima a margem após comissão e pensão. Ele funciona só com avisos.

No **Hubzy 3.7**, abra [Farm inteligente → Progresso](docs/farm-e-itens.md#progresso-do-treinador-e-do-inicial) para estimar o tempo até o nível desejado e o Ao2 do inicial. Veja o rendimento por dia, os intervalos sem leitura e os avisos de bônus de XP. O painel compara as hunts que você já testou com o mesmo Pokémon e nas mesmas condições.

No **Hubzy 3.6**, o [Sniper de upgrades](docs/sniper-hubzy.md) destaca melhorias por vaga e permite reconferir anúncios vistos nas últimas 24 horas. A fila acompanha itens nas duas moedas. A Feira real estima margens durante a retenção. Os painéis de sorteios separam pedidos, resultados e entregas.

[Negociação e revenda](docs/uso.md#negociação-e-revenda) simula saídas em outra moeda e após treino. O diário por código acompanha custos e evolução. Um aviso ajuda a conferir o preço antes de publicar no RMT. As compras do sniper PvP e da Feira continuam com suas próprias autorizações.

No **Hubzy 3.6 e Chrome 1.9**, abra [Guia → Início](docs/uso.md#guia) para buscar ferramentas e fixar três favoritos. No Hubzy, **Partidas PvP** mostra a contribuição individual em dano, os abates e a sobrevivência quando há dados completos na última leitura.

Na barra do jogo, **↗** amplia o painel em telas maiores. No Hubzy, [Radar de upgrades → Revisar](docs/sniper-hubzy.md#radar-de-upgrades) mostra trocas que melhoram uma vaga e ficam fora dos critérios automáticos. Compare o ganho da vaga com o ganho do time e confira os avisos de alcance e fraquezas antes de decidir.

## Experimente em um minuto

Baixe o arquivo [**index.html**](index.html) e abra-o no navegador. Se estiver no GitHub, use **Download raw file**. A demonstração funciona sem conta, servidor, extensões ou acesso à rede. A captura do jogo é ilustrativa. Os painéis são interativos.

1. Em **Feira → Coleta**, veja como uma venda de quatro pedras vira um preço por unidade.
2. Clique em **Usar 50 Ultra Balls**. O painel Bolas abre e recalcula o consumo e o tempo restante.
3. Abra **PvP** para consultar a vaga premiada 2.000. Com 1.930 PR e corte em 2.100, faltam 171 pontos para superar o corte. Expanda as partidas para conferir o saldo das últimas 20 e as janelas de 1 h, 6 h e 24 h.
4. Em **Guia → Time**, pesquise por espécie ou tipo e compare a formação com os rivais do exemplo.
5. Em **Guia → Preços → Avaliar venda**, escolha **Item**, pesquise Leaf Stone e informe 4 unidades. Compare os preços por moeda e clique numa faixa para ver o líquido do lote.
6. Use **Reiniciar** para apagar as alterações da demonstração.

<table>
  <tr>
    <th width="33%">Feira</th>
    <th width="33%">Bolas</th>
    <th width="33%">PvP</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/img/feira.png" alt="Carteira virtual com saldo, projeções e posições"></td>
    <td valign="top"><img src="docs/img/bolas.png" alt="Consumo e autonomia de Ultra Ball e Beast Ball"></td>
    <td valign="top"><img src="docs/img/pvp.png" alt="PR do mês, distância até o corte e meta diária"></td>
  </tr>
</table>

<table>
<tr><th width="50%">Seleção por nome ou tipo</th><th width="50%">Formação e cobertura</th></tr>
<tr><td valign="top"><img src="docs/img/seletor.png" alt="Seletor de Pokémon com filtro por tipo"></td>
<td valign="top"><img src="docs/img/time.png" alt="Fileiras e confrontos para cinco integrantes"></td></tr>
</table>

### Qual margem compensa?

<table><tr>
<td width="42%"><img src="docs/img/carteiras.png" alt="Demonstração das estratégias de revenda na Feira"></td>
<td valign="top">

Em <b>Feira → Teste</b>, quatro carteiras virtuais recebem as mesmas ofertas. Três pedem 5%, 10% ou 15% de margem. A quarta ajusta a margem conforme a frequência das vendas públicas.

Compare o lucro por hora com o capital parado. Uma oferta só vira receita simulada se aparecer demanda posterior compatível com o preço e a concorrência observada.

[Abrir a metodologia](docs/modelo.md) · Dados ilustrativos na imagem.

</td></tr></table>

<details>
<summary>Ver vendas, partidas recentes e preferências</summary>

<table><tr>
<td width="34%" valign="top"><img src="docs/img/vendas.png" alt="Histórico de vendas por moeda"></td>
<td width="34%" valign="top"><img src="docs/img/tracker.png" alt="Tracker com resultados por janela"></td>
<td width="32%" valign="top"><img src="docs/img/ajustes.png" alt="Configuração dos atalhos e do alerta"></td>
</tr></table>
</details>

## Um erro que mudava o preço em 502 vezes

A tabela pública do jogo podia trazer a quantidade dentro do nome do item. Em uma venda de **502× Earth Stone** por **27.610.000 Coins**, o campo de quantidade veio vazio. Interpretar esse registro como uma unidade distorcia o preço de referência.

O [normalizador](extension/src/global-market-protocol.js) agora reconhece o multiplicador, calcula **55.000 Coins por pedra** e preserva a identificação anterior da venda para evitar duplicação. O mesmo tratamento vale para registros antigos ao exibir e exportar. O caso virou um [teste de regressão](tests/global-market-protocol.test.js).

## Como as estimativas funcionam

| Módulo | Dados observados | Resultado calculado |
| --- | --- | --- |
| [Guia](docs/img/inicio.png) | Elenco informado, tipos e rivais | Composição de até cinco Pokémon, duelos de treino e alertas de preços |
| [Avaliar venda](docs/uso.md#avaliar-venda) | Ficha do Pokémon ou item, quantidade e vendas por moeda | [Faixas em Coins e Gemas](docs/img/avaliador.png), confiança e receita líquida |
| Feira | Anúncios e vendas públicas em Coins | Teto de entrada, sorteio e resultado virtual após custos |
| Top Catch | Espécies da semana, corte do Top 100 e estoque de Ultra | [Rota simulada](docs/img/top-catch.png) com meta pessoal ou Top 100, tempo e orçamento |
| Bolas | Quedas e reposições de estoque durante a medição | Consumo por hora visível e autonomia por tipo de bola |
| PvP | PR mensal, vaga 2.000 e partidas do Tracker | [Previsão para superar o corte](docs/img/pvp.png), ritmo mínimo e risco de perder a vaga |

**[Radar de upgrades](docs/uso.md#radar-de-upgrades)** compara os anúncios em Coins com os cinco da sua equipe. Mostra quem pode sair, a cobertura por tipo, o saldo após a compra e uma estimativa de revenda quando há vendas comparáveis. No [Hubzy 2.5](docs/sniper-hubzy.md#radar-de-upgrades), alterne entre Farm, PvP e Descartes para conferir o encaixe no time, os motivos de recusa e o preço em relação às vendas recentes.

No Hubzy 3.0, abra **[Guia → Início → Central de comando](docs/uso.md#central-de-comando)** para ver os ganhos do dia, onde farmar, projetos de evolução, duplicatas para avaliar, reforços, torneios e automações. Em [Evolução e competição](docs/uso.md#evolução-e-competição), compare refinar, evoluir ou comprar pronto e confira o histórico dos quintetos e das derrotas.

No [Hubzy 3.2](docs/uso.md#desempenho-no-hubzy-32), a Feira, a Economia e os radares passam a compartilhar as leituras recentes. Em **Guia → Início → Desempenho da Rotom**, acompanhe o tamanho do catálogo em memória e a estimativa de memória JavaScript da aba.

A [Feira real em Coins do Hubzy 3.1](docs/uso.md#feira-real-em-coins) permite autorizar um teste de compra no RMT. Vem desligada, usa um limite cumulativo por treinador e não reinveste o saldo. A revenda é manual.

A **[Feira em Gemas](docs/uso.md#economia-e-patrimônio)** acompanha oportunidades de revenda com carteiras virtuais separadas para Coins e Gemas. Em Economia e patrimônio, confira a cotação dos bens, a concorrência, o giro dos anúncios e o lucro das vendas reais com custos informados.

O **[Relatório diário do Hubzy 2.7](docs/uso.md#relatório-diário)** reúne farm por período, PvP por formação, torneios, oportunidades passadas, sinal do sniper por moeda e a classificação da coleção. Simule um reforço com um orçamento em Coins ou Gemas. Tudo funciona localmente, inclusive com o compartilhamento desligado.

No **[Gestor de coleção do Hubzy 2.6](docs/uso.md#gestor-de-coleção)**, filtre os Pokémon por origem e função. Guarde planos de evolução e reservas por exemplar. O Guia cruza as fichas com as equipes lidas antes de sugerir a revisão de uma duplicata. Nenhum Pokémon é movido, anunciado ou vendido pelo Gestor.

No **[Montar time do Hubzy 2.5](docs/uso.md#montar-time-no-hubzy-25)**, compare o PvP ranqueado com as equipes dos torneios, simule trocas e teste a chance de título para diferentes taxas de vitória por partida. O Showdown usa o limite de nível 150 na avaliação de reforços.

No Hubzy 2.5, **[Minha conta](docs/uso.md#minha-conta)** mostra a variação de saldo em cada moeda, estoques visíveis, anúncios e resultados estimados por formação. A consulta por IA é opcional e vem desligada.

O [Sniper de upgrades PvP](docs/sniper-hubzy.md) do Hubzy acompanha Pokémon em Coins e Gemas com limites independentes. Ative só os avisos ou autorize uma tentativa em uma moeda específica.

No Hubzy, abra **Guia → Início** para usar o [Radar de itens em Gemas e o Farm inteligente](docs/farm-e-itens.md). O radar calcula quanto sobra na revenda de um lote após a comissão e mostra as vendas recentes. O Farm compara XP, capturas, abates e Coins líquidos por hora entre hunts com o mesmo evento e equipamento.

A Feira usa uma carteira fictícia. No pacote separado do Hubzy, abra **Guia → Compras** para comprar no RMT ou repor estoque na loja. As [compras automáticas são opcionais](docs/uso.md#compras-automáticas-no-hubzy), desligadas por padrão. A reposição monitora bolas, poções e revives sem prazo e retoma ao reabrir o jogo com o mesmo treinador, até você desligá-la. O RMT continua limitado a uma tentativa por ativação. Uma oferta que desaparece não é contabilizada como venda. O valor projetado do estoque e o lucro virtual realizado aparecem separados.

Para Pokémon, o modelo foi treinado com 5.000 registros de vendas. O treinamento usa Python e scikit-learn. A extensão executa a inferência localmente em JavaScript. A [validação temporal](docs/modelo.md) explica o que foi medido e por que um preço estimado não garante liquidez.

## Instalação

Para usar o **[piloto opcional do Hubzy](docs/uso.md#piloto-automático-do-hubzy)**, gere o pacote separado com `python scripts/build_hubzy.py` e extraia o ZIP de sufixo `Hubzy`. O piloto gasta Ultra Balls reais somente após ativação explícita. A extensão em `extension/` e o ZIP de sufixo `Chrome` mantêm o Top Catch em simulação.

No Chrome, abra `chrome://extensions`, ative o modo do desenvolvedor e escolha **Carregar sem compactação**. Selecione [extension/](extension/). No Hubzy, carregue a pasta extraída do ZIP de sufixo `Hubzy` para usar o piloto ou as compras opcionais. A pasta [`extension/`](extension/) serve para a versão comum. O arquivo `manifest.json` fica diretamente nessa pasta. O [guia de uso](docs/uso.md) cobre a atualização das versões separadas, a coleta em segundo plano e os controles de simulação.

No macOS, a [integração local com o T3 Code](mcp/README.md) consulta anúncios e vendas da Feira no Hubzy e compara reforços por preço, atributos, poder estimado e cobertura de tipos. O servidor MCP funciona apenas para leitura. Consultas pessoais exigem vínculo com um único treinador no ambiente local do cliente e permissão no Hubzy. A estratégia tem permissão adicional.

## Testes

Na raiz do projeto, com Node.js 22 ou superior e Python 3.11 ou superior, execute os dois comandos.

```sh
node --test tests/*.test.js
python -m unittest discover -s tests -p "test_*.py"
```

Para testar no Google Chrome com um perfil temporário e servidor de jogo simulado, instale `playwright-core@1.66.0` em um ambiente Node e rode `node scripts/test_chrome.cjs`. O [guia de publicação](store/README.md) descreve o pacote e a verificação da loja.

Para testar o Radar de upgrades com equipe, ofertas e vendas simuladas, rode `node scripts/test_upgrades.cjs`. O teste verifica a busca com o Guia fechado, a importação do CSV, a persistência após recarga e a separação por treinador.

Execute `node scripts/test_ui.cjs` na edição Chrome e repita com `ROTOM_EXTENSION` apontando para o Hubzy extraído. O teste percorre os atalhos, verifica a busca, recarrega o perfil temporário e confere as telas em 320 e 1.280 px. Defina `ROTOM_SHOTS` com uma pasta existente para guardar capturas.

Com `ROTOM_EXTENSION` apontando para o Hubzy 3.9 extraído, rode `node scripts/test_sniper.cjs`. O teste usa ofertas fictícias para conferir a revenda, o isolamento da Feira, a persistência dos avisos e a tentativa única de compra.

Com `ROTOM_EXTENSION` apontando para a pasta extraída do Hubzy 3.9, rode `node scripts/test_farm.cjs`. O teste simula batalhas e vendas, confere a troca de treinador e verifica se uma página vazia retira uma oferta antiga do radar em Gemas. Também confere a separação entre Coleção e Depot, a confirmação de ações manuais, os planos de torneio, as chances, o mercado e a largura do Guia em 320 e 1.280 pixels.

Para testar o comprador, defina `ROTOM_EXTENSION` com o caminho absoluto do pacote extraído do Hubzy e rode `node scripts/test_buyer.cjs`. O script usa controles fictícios e bloqueia a rede do jogo. Com a pasta `extension/` ele verifica a ausência do comprador.

Para comparar as consultas com o mercado local do Hubzy no macOS, instale as dependências com `npm ci --prefix mcp` e rode `node --expose-gc scripts/bench_market.cjs`. O teste usa uma cópia temporária dos registros públicos e confere se os preços, os grupos de ofertas e as duas carteiras simuladas coincidem. Os números descrevem a memória do teste em Node, sem medir o Hubzy.

Para reconstruir a demonstração depois de alterar a interface, rode `python scripts/build_demo.py`. O gerador usa os mesmos módulos da extensão, substitui a conexão com o jogo por exemplos locais e ignora qualquer histórico pessoal de migração.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| [extension/](extension/) | Manifest V3, barra, preferências, módulos e inferência |
| [training/](training/) | Treino dos modelos de preço e validação temporal |
| [tests/](tests/) e [fixtures/](fixtures/) | Contratos, cenários de mercado e cálculos |
| [demo/](demo/) e [scripts/](scripts/) | Ambiente de demonstração e gerador do HTML independente |
| [docs/](docs/) | Uso, arquitetura, metodologia e créditos |

Projeto independente de fã. A imagem de gameplay e os ícones da capa vêm do site oficial do PokéIdle. Consulte os [créditos e a origem dos dados](docs/creditos.md).
