# Farm e revenda de itens no Hubzy

Abra **Guia → Início** dentro do jogo. Os dois painéis funcionam com o Guia fechado e têm controles de pausa separados. A sessão precisa estar conectada para receber novas observações.

## Radar de itens em Gemas

1. Em **Feira → Coleta**, ative os anúncios e o histórico de vendas. Use **Guia → Meu mercado → Ler meu RMT** para atualizar a lista de anúncios próprios a excluir.
2. Em **Radar de itens em Gemas**, comece por **Com margem**. O retorno mínimo padrão é 5% após a comissão. Também é possível escolher qualquer retorno positivo, 10% ou 20%. O filtro fica salvo por treinador.
3. Abra **Todos** para consultar um item pelo nome e ver o motivo de uma exclusão. Expanda **Preço de equilíbrio** para ver o teto de compra, a mediana das vendas e a concorrência quando houver dados suficientes.
4. Para acompanhar um preço de compra para uso próprio, crie um alerta com o nome exato em **Guia → Radar → Alertas** e preencha o teto em Gemas. O alerta independe da rentabilidade da revenda. Nenhuma dessas ações compra ou anuncia o item.

A coleta alterna itens com alerta e outros itens do catálogo na fila da Feira. O horário de cada leitura aparece no cartão. Uma página nova, mesmo vazia, substitui a anterior. A ausência de um anúncio não conta como venda. Vendas de bicicletas e casas numeradas entram no grupo da mesma raridade.

### Como interpretar a margem

A análise considera o lote inteiro da oferta mais barata observada e verifica se cabe no saldo. O preço estimado de saída por unidade é o menor entre o primeiro quartil ponderado das vendas em 14 dias e uma Gema abaixo do próximo anúncio. Sem concorrente observado, vale o quartil.

Numa compra de **750 Gemas**, a revenda por 850 devolve 722 após descontar 15% e arredondar para baixo. A perda seria de 28 Gemas. Para empatar, seria preciso vender por pelo menos **883**. Para alcançar 5%, seriam necessárias **928**.

Para aparecer em **Com margem**, a oferta deve estar aberta, fora de retenção, com quantidade conhecida e leitura há menos de 15 minutos. O radar exige confiança média ou alta, ao menos duas vendas nas últimas 24 horas e volume vendido no período suficiente para cobrir o lote. A referência considera a dispersão, a concentração das vendas no tempo e a tendência recente. O histórico é parcial. Antes de negociar, confira no RMT a disponibilidade, a quantidade e o preço atual.

## Farm inteligente

O primeiro abate marca o início da medição. A partir do segundo, o painel mostra XP por hora para o treinador e para o Pokémon, abates por hora, capturas, drops e Coins líquidos. O custo usa o preço de loja das bolas, poções e revives consumidos. Uma reposição de estoque não é descontada de novo. Se faltar o preço de um uso, o líquido fica indisponível.

**Estimar revenda** consulta o histórico local para avaliar os drops e até 24 fichas recentes elegíveis por grupo, excluindo vendas automáticas. A referência usa a mediana com confiança média ou alta, desconta a comissão e considera um dia de pensão para Pokémon. A projeção fica separada da receita da hunt.

Em **Comparar por**, escolha Coins líquidos, XP do treinador, XP do Pokémon, capturas ou abates. Meça ao menos cinco minutos e 20 abates em cada uma de duas hunts com o mesmo evento e a mesma bicicleta. O painel recomenda a melhor média observada quando há vantagem e a condição da bicicleta é conhecida. Mudanças de equipe e outros bônus também podem afetar a comparação.

**Equilíbrio** usa as taxas por hora de XP do treinador, Coins líquidos, capturas e quantidade de drops. Divide cada taxa pelo maior valor absoluto do grupo e calcula a média com pesos iguais, em pontos. Não usa o preço dos drops. Ignora métricas zeradas em todas as hunts e exclui custos incompletos. Empates ficam sem recomendação.

Ao trocar de hunt, evento ou bicicleta, reconectar ou passar mais de 90 segundos sem abate, a contagem de intervalos recomeça. O seletor permite consultar as condições separadamente. Para testar uma bicicleta, compare a mesma hunt a pé e equipada sob o mesmo evento. A medição considera até sete dias de registros locais e não muda o local de caça.

### Progresso do treinador e do inicial

No Hubzy 3.7, abra **Guia → Farm inteligente → Progresso** com a medição ligada. O painel só observa a caça. Os avisos ficam no Guia, sem abrir janelas, comprar bônus, retomar uma sessão ou trocar seu Pokémon.

- **Treinador** começa no próximo múltiplo de 50. Digite outro nível na meta para recalcular. A curva da Poképédia usa 50 × (L³ − 6L² + 17L − 12) ÷ 3. A previsão desconta o XP parcial quando a barra confirma o total do nível. Na falta dele, mostra o prazo desde o começo do nível. São horas efetivas de caça, mantendo a taxa observada. A média do dia para a hunt pode incluir outros bônus e Pokémon até haver uma amostra comparável.
- **Ao2** usa o contador de Habilidades do Inicial. Com o inicial em campo, abra a ficha dele e aguarde alguns segundos. O painel separa os abates confirmados dos estimados desde a leitura, até 150.000. A identificação usa espécie, potência, soma de IV, qualidade e brilho visíveis. Exemplares idênticos podem se confundir. Se trocar de sessão ou de equipe, reabra a ficha para corrigir a estimativa. Só a ficha confirma o desbloqueio.
- **Recomendação de hunt** dá prioridade aos abates do inicial durante o treino e ao XP do treinador nas demais situações. São necessários pelo menos cinco minutos e 20 abates por hunt, com o mesmo perfil do Pokémon em campo, evento, multiplicador de XP, bicicleta e fase do Ao2. A comparação específica começa na 3.7. O nível e o refinamento podem variar entre medições.
- **Bônus de XP** lê os prazos exibidos quando você abre o detalhe de XP +% na caça. Deixe a janela aberta alguns segundos. O Guia avisa na última hora estimada. Os prazos são arredondados pelo jogo. Reabra o detalhe após renovações ou para conferir um prazo vencido.
- **Histórico diário** reúne XP, abates, Coins líquidos do farm e níveis observados por dia de Brasília. O tempo mede intervalos entre abates. **Lacunas** mostra até 48 intervalos acima de 90 segundos. Na primeira leitura, o painel verifica também os minutos disponíveis das últimas 24 horas. Uma lacuna pode indicar troca de área, sessão pausada, queda de conexão ou falha na medição. Não é prova de perda de XP.
