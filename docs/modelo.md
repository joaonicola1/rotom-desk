[← Rotom Desk](../README.md)

# Preço conservador e margem de revenda

## Avaliador de venda

**Guia → Preços** estima quanto pedir por unidade. A Feira responde a outra pergunta, quanto pagar para revender. Cada moeda tem sua própria amostra. Uma oferta ainda aberta, removida ou em retenção nunca entra no cálculo de vendas.

O [avaliador](../extension/src/guide/valuation.js) usa os últimos 14 dias. Para Pokémon, compara a forma exata e filtra os atributos informados. A tolerância de nível é o maior valor entre 10 e 25% do nível. O IV total pode variar em 20 pontos, cada IV declarado em 12 e a nota e a qualidade em 0,1. Potência, shiny, tipo de TM informado, presença de Z-Move, AoE e refino precisam ser compatíveis. Atributos correlacionados ajudam a selecionar semelhantes. Não há acréscimos fixos ao preço por atributo.

O CSV distribuído com a extensão complementa as vendas de Pokémon em Coins apenas antes do primeiro minuto já coberto pela coleta local. Faltam IVs individuais e alguns extras no CSV. Registros incompletos recebem peso menor quando faltam atributos consultados e não comprovam melhorias. Com uma amostra local suficiente de fichas compatíveis e completas para o filtro, o CSV sai do cálculo. A consulta de itens pondera a proximidade do tamanho dos lotes.

- O peso cai pela metade a cada três dias e diminui com a distância entre fichas. Vendas do mesmo minuto dividem o peso para limitar o efeito de rajadas. O horário não identifica compradores nem prova automação.
- Os percentis ponderados 25, 50 e 75 dão as três faixas. O painel mede a dispersão dividindo a diferença entre os quartis pela mediana. Para recomendar, exige 5 vendas em 3 minutos distintos, uma venda em até 72 horas e dispersão de até 100%.
- Com 3 ou 4 vendas de Pokémon em pelo menos 3 minutos distintos, última venda em até 72 horas e amplitude até a mediana, o painel pode exibir a mediana simples observada. Esse número não preenche o preço, não gera as faixas e não dispara o aviso de subpreço.
- Com menos de 5 comparáveis e nível e potência preenchidos, o avaliador procura até 3 fichas próximas por moeda. Mantém forma, potência e restrições de extras e IVs individuais. Admite diferenças de até 20 níveis ou 50% do nível, o que for maior, até 50 de IV total e até 0,25 de nota e qualidade. Exibe as diferenças que excederam a tolerância original, sem repetir minuto já usado. Esses exemplos ficam fora de todas as estatísticas da estimativa.
- A confiança é um indicador heurístico. É baixa para ficha parcial, uso do CSV, lacunas, menos de 6 minutos distintos, dispersão acima de 45%, variação acima de 35% ou mais de 24 horas sem vendas. Pode ser alta com 15 minutos distintos e dispersão de até 20%. A tendência compara a mediana ponderada das últimas 24 horas com o período anterior, com 3 vendas de cada lado.
- O líquido parte do valor do lote. O Guia aplica a comissão por moeda e produto, com arredondamento conservador. A pensão é deduzida da receita em Coins ou exibida separadamente em vendas por Gemas. O custo de aquisição é opcional. O programa não converte moedas.

### Validação temporal

O [teste retrospectivo](../scripts/check_valuation.cjs) lê pela entrada padrão uma lista JSON de vendas normalizadas, no formato retornado pelo coletor. Para cada venda, só admite vendas anteriores já observadas pelo coletor. O relatório separa moeda, espécie ou item e volume nas últimas 24 horas. Mostra cobertura, erro percentual absoluto mediano e a proporção de estimativas abaixo da venda, inclusive por mais de 20%, em cada faixa.

```sh
node scripts/check_valuation.cjs < vendas-normalizadas.json
```

A opção `--archive-known-at=2026-12-12T01:57:24-03:00` inclui o arquivo distribuído a partir da primeira disponibilidade documentada nesta versão do repositório. A opção `--by-sale-time` permite comparar um cenário hipotético sem atraso de coleta. Nenhuma venda concluída permite inferir quanto tempo um anúncio levou para vender. As faixas em Gemas precisam de amostra própria para medir o erro nessa moeda.

## A pergunta do modelo

A Feira precisa decidir quanto pagar por um Pokémon antes de saber por quanto ele será revendido. Superestimar o preço pode imobilizar capital e consumir a pensão. Por isso a regra usa o primeiro quartil dos preços comparáveis, o P25, como ponto de partida.

O [treino em Python](../training/train_model.py) usa regressão quantílica com árvores de decisão e o logaritmo do preço. A espécie ou variante é codificada como categoria. Nível, nota, qualidade, potência e IV total completam os atributos. Uma versão do treino equilibra o peso de cada comprador por espécie para reduzir o efeito de compras repetidas. Essa ponderação não identifica bots.

### Critérios de entrada

1. Exigir pelo menos 30 vendas da forma e 10 vizinhos próximos. Usar até 20 vizinhos.
2. Buscar a mesma potência, diferença de nível até o maior entre 10 e 25% do nível, diferença de IV até 20 e de nota e qualidade até 0,1.
3. Usar o menor valor entre P25 dos vizinhos e as previsões P25 com e sem ponderação por comprador. Uma oferta visível mais barata e comparável pode reduzir a referência.
4. Descontar a comissão e a pensão antes de testar a margem mínima.

Há informações ausentes na série histórica, incluindo Z-Move, TM de área e refinamento. Quando o estado de Z-Move é incerto, uma posição automática pode ser exibida como condicional. A avaliação não atribui um prêmio inventado a esse atributo.

Itens seguem uma regra separada com pelo menos cinco ofertas recentes comparáveis, quantidade e preço unitário. O preço pedido não comprova revenda. O histórico alimenta o filtro de pedras, a margem dinâmica e a demanda simulada. O modelo de preço de Pokémon continua dependendo da base de treino e perde validade após sete dias.

## Exemplo reproduzível

Com revenda estimada em 25 milhões, compra de 15 milhões, comissão de 15% e três dias de pensão a 100 mil Coins, o lucro se a venda ocorrer é de **5.950.000 Coins**.

```text
Receita líquida = 25.000.000 × 0,85 = 21.250.000
Capital usado   = 15.000.000 + 300.000 = 15.300.000
Resultado       = 21.250.000 − 15.300.000 = 5.950.000
Retorno         = 5.950.000 ÷ 15.300.000 ≈ 38,89%
```

O [motor JavaScript](../extension/src/core.js) calcula o teto com `floor(0,85 × revenda / (1 + margem) − pensão)`. A carteira automática aceita margens de 5%, 10%, 15% e 20%. O padrão é 15%. O número de participantes é uma hipótese configurável. Cada anúncio usa o mesmo resultado de sorteio nas quatro carteiras quando a retenção e o número de participantes são iguais.

### Liquidez e revenda virtual

A carteira dinâmica considera somente vendas em Coins já conhecidas e concluídas nas seis horas anteriores. A classificação usa a primeira linha aplicável.

| Margem | Vendas mínimas | Minutos distintos | Última venda |
| --- | ---: | ---: | ---: |
| 10% | 20 | 10 | até 15 min |
| 15% | 5 | 3 | até 30 min |
| 25% | 3 | 2 | até 60 min |
| Bloquear | Demais casos | | |

Os critérios de entrada das pedras continuam obrigatórios. Na comparação de Pokémon, a espécie e a potência precisam coincidir, a tolerância de nível é o maior entre 10 níveis e 25%, a de IV é 20 e as de nota e qualidade são 0,1. São excluídos extras incompatíveis informados na venda. Os dados públicos podem omitir o Z-Move.

A saída exige uma venda compatível após dois minutos da entrada e posterior à última mudança de preço. O preço público unitário precisa alcançar o pedido simulado. A demanda desconta primeiro as unidades concorrentes observadas à frente. Uma negociação só pode atender uma posição por carteira. O crédito usa o pedido simulado, deduz 15% de comissão e só entra quando há demanda para a quantidade inteira. A data da venda de Pokémon precisa estar dentro da pensão.

A fila é uma aproximação baseada na vitrine parcial. Reprecificar reinicia a fila e a quantidade atendida. A tabela pública não informa se a nossa oferta seria escolhida, nem garante que um comprador aceitaria outra ficha.

## Validação temporal

O [relatório incluído](../extension/data/validation.json) contém três blocos de teste em ordem cronológica. A tabela resume a previsão P25 com ponderação por comprador no subconjunto com comparáveis elegíveis. O erro absoluto mediano está em Coins. A última coluna informa a parcela de previsões que ultrapassaram o preço observado em mais de 20%.

| Bloco | Linhas testadas | Elegíveis | Erro absoluto mediano | Superestimação acima de 20% |
| --- | ---: | ---: | ---: | ---: |
| 1 | 497 | 108 | 2.797.240 | 4,63% |
| 2 | 504 | 149 | 3.242.296 | 3,36% |
| 3 | 501 | 112 | 3.510.640 | 1,79% |

Apenas 369 de 1.502 linhas de teste tinham comparáveis elegíveis. Essa cobertura limita a interpretação dos resultados em espécies raras. Os erros medem preço de negócios já concluídos. Para avaliar lucro por hora ainda seria necessário conhecer as disputas perdidas, o tempo em estoque e a probabilidade de conseguir revender.

## Atualizar a base

O modelo empacotado usa 5.000 vendas da exportação de 10 e 11 de dezembro de 2026. O motor bloqueia novos sinais de Pokémon quando a venda mais recente da base tem mais de sete dias. A interface e os exemplos da demonstração permanecem disponíveis.

Use a exportação oficial da **Tabela de preços** em CSV UTF-8 separado por ponto e vírgula. O arquivo de vendas coletadas pelo painel tem outro esquema. A exportação para treino deve incluir Data, Tipo, Item, Moeda, Valor unitário, Nível, Shiny, Nota, IV total, Potência, Qualidade e Comprador. A data segue o formato `AAAA-MM-DD HH:MM` no fuso de Brasília.

Com Python, NumPy e scikit-learn disponíveis, execute os comandos a partir da raiz do projeto. O modelo incluído foi treinado com scikit-learn 1.10.0. O treino substitui os artefatos da pasta de saída. Guarde a exportação bruta fora do repositório.

```sh
python -m pip install numpy scikit-learn
python training/train_model.py ../vendas.csv --output extension/data
node --test tests/*.test.js
python scripts/build_demo.py
```

O treinamento descarta as chaves dos compradores antes de exportar os dados do modelo. A inferência no jogo usa JavaScript e dispensa a instalação de Python.
