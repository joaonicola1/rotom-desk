[← Rotom Desk](../README.md)

# Próximas melhorias

## Sugestão de preço de venda em Coins e Gemas

**Prioridade alta · Planejada para Guia → Preços**

Ao escolher um Pokémon da equipe ou do depósito, ou um item da mochila, o jogador deve conseguir decidir por quanto anunciar e quanto vai receber. A ferramenta apenas orienta. O jogador decide o preço e publica o anúncio no jogo.

### O que mostrar

- Duas avaliações lado a lado, uma em **Coins** e outra em **Gemas**. Cada avaliação usa apenas negócios da própria moeda.
- Uma faixa de venda rápida, um preço de referência e uma opção para quem pode esperar. Mostrar a liquidez observada e evitar prometer prazo de venda.
- Valor líquido após comissão, pensão em Coins e, se o jogador informar o custo de aquisição, lucro estimado. Em vendas por Gemas, mostrar separadamente as Gemas recebidas e os custos em Coins.
- Quantidade de vendas comparáveis, período, última venda, dispersão dos preços e confiança. Permitir abrir os exemplos que sustentam a sugestão.

### O que influencia o preço

| Grupo | Variáveis a conferir |
| --- | --- |
| Pokémon | Espécie, forma, shiny, nível, potência, nota, qualidade, IV total e distribuição dos IVs relevantes para a espécie |
| Extras | Z-Move, TM, AoE e refinamento. Verificar o que a nota já incorpora para evitar contar o mesmo atributo duas vezes |
| Itens e pedras | Tipo, quantidade, preço unitário, tamanho do lote e total do anúncio |
| Mercado | Vendas concluídas recentes, tendência, volume, concorrência, diferença entre pedidos e vendas, eventos e concentração de negócios repetidos |

### Ordem de implementação

- [ ] Verificar se o jogo disponibiliza vendas concluídas em Gemas. Hoje o Guia tem vendas concluídas em Coins e anúncios nas duas moedas. Preservar moeda, data, quantidade e atributos disponíveis em cada registro.
- [ ] Separar vendas de anúncios e comparar exemplares semelhantes. Tratar atributos ausentes como desconhecidos. O [teto de compra da Feira](modelo.md) responde a outra pergunta e não deve virar preço sugerido de venda.
- [ ] Quando faltarem comparáveis recentes, exibir **amostra insuficiente** na moeda afetada. Mostrar os anúncios como referência separada, sem converter automaticamente Coins em Gemas.
- [ ] Validar cada faixa com vendas posteriores, sem usar dados futuros na estimativa. Medir erro e frequência de preços abaixo do mercado por moeda, espécie e liquidez.
- [ ] Testar um Pokémon comum, um shiny com extras, uma forma rara sem histórico, uma pedra em lote e um caso com vendas apenas em Coins.
