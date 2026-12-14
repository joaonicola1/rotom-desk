# Meu mercado no Hubzy

Abra **Guia → Meu mercado** com o jogo conectado. **Ler meu RMT** abre as telas de anúncios e de vendas do treinador e volta ao jogo. Deixe os menus fechados até a leitura terminar. A leitura usa a mesma fila da reposição e do sniper, sem executar operações de compra, edição ou venda. Se a leitura falhar, a última consulta completa permanece salva por treinador.

- **Anúncios** mostra preço por unidade, lote, mudança de preço entre leituras, menor concorrente observado e mediana ponderada das vendas comparáveis. “Acompanhado desde” indica a primeira leitura local consecutiva daquele anúncio.
- **Vendas** mostra a primeira página do histórico do jogo. Os totais são brutos, separados por moeda e limitados aos itens e Pokémon dessa página. Uma oferta que saiu da lista nunca vira uma venda por inferência.
- **Rever preços** relê o catálogo e as vendas da Feira local. Ative a coleta e o histórico em **Feira → Coleta**. Os dados são parciais. A comparação ignora seus anúncios identificados na última leitura, agrupa pelo mesmo nome e moeda e considera ofertas vistas nas últimas duas horas. Para Pokémon, aplica os filtros da avaliação de venda. Uma oferta vista pode ter mudado ou saído.

## Revenda

Para acompanhar só itens em Gemas com o Guia fechado, use o [Radar de itens em Gemas](farm-e-itens.md#radar-de-itens-em-gemas). Ele acompanha a página mais recente de cada item e separa ofertas com margem das que ainda precisam de conferência.

Em **Guia → Meu mercado → Revenda**, selecione moeda, categoria e retorno mínimo. O filtro começa em 5%. O painel só simula. O saldo e a autorização do sniper de PvP continuam independentes da simulação. Com o painel visível, as comparações são atualizadas a cada 90 segundos se os detalhes estiverem fechados. Para atualizar seus anúncios e vendas, use **Ler meu RMT** novamente.

- A entrada considera o lote inteiro da oferta mais barata de cada item. Pokémon são comparados por ficha e nível disponível. A simulação só considera ofertas que cabem no saldo. Para um Pokémon em Gemas, a oferta precisa ter menos de 15 minutos, estar livre de retenção, ter confiança média ou alta e pelo menos duas vendas comparáveis nas últimas 24 horas.
- A saída usa o menor entre o primeiro quartil das vendas e o próximo preço anunciado menos uma unidade monetária. O avaliador exige ao menos cinco vendas em três minutos distintos, uma delas nas últimas 72 horas. Valores dispersos demais ou atributos desconhecidos podem eliminar a estimativa.
- O lucro desconta a taxa e o custo total de compra. Em Coins, desconta também um dia de pensão para Pokémon. Em Gemas, a pensão aparece à parte em Coins. O retorno divide esse lucro pelo custo. Um prazo maior de venda pode aumentar a pensão. A lista de acompanhamento mostra o teto por unidade para atingir o retorno selecionado.
- O giro é alto com pelo menos cinco vendas e o dobro do lote vendido em 24 horas. É médio com duas ou mais vendas e volume para o lote. Nos demais casos é baixo. O giro usa o histórico parcial observado e não prevê quando a venda ocorrerá.
- Ofertas vistas há 15 minutos ou mais exigem reconferência e aparecem depois das recentes. A análise exclui leituras de duas horas ou mais. Verifique o preço, a quantidade e a disponibilidade no jogo antes de decidir.
