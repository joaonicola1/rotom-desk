# Referência de mercado para a Rotom Desk

Analisei o [Rotom Sniper – Assistente PokéIdle](https://chromewebstore.google.com/detail/rotom-sniper-assistente-p/olccbpdjdkbfgondiiaicmlifhbcggmk) 1.5.11 em 12 de dezembro de 2026. A implementação da Rotom Desk usa o coletor e o armazenamento que o projeto já tinha. O pacote de referência, seu código e seus recursos gráficos ficaram fora do projeto.

## O que foi conferido

- **No Hubzy**, abri o painel de novidades, os controles do radar e da reposição, o histórico de tetos, a área de anúncios próprios e o catálogo. Em Ancient Stone, conferi a lista de ofertas em Gemas com vendedor, quantidade, preço unitário, total e atalhos para criar regra ou comprar. A lista de anúncios próprios estava vazia.
- **Em um perfil temporário do Chrome**, verifiquei a assinatura do pacote da loja e o identificador da extensão. Com o jogo simulado e a rede bloqueada, busquei Leaf Stone, salvei tetos de 56.000 Coins e 12 Gemas para quatro unidades, mudei para 11 Gemas e seis unidades, pausei a regra, conferi o histórico e a excluí. O contador estava zerado. No perfil Basic, percorri as categorias, limpei a seleção e testei três casos recusados pelo painel. Foram eles a regra sem teto, a quantidade de 21 unidades e o modo infinito. O limite exibido era de cinco regras e de uma a vinte unidades por regra.
- **Após recarregar o perfil de teste**, conferi as preferências de shiny, potência 5, nota mínima 4, exclusão de Outland e reposição de Ultra Ball abaixo de 220 até 800, com reserva de 80.000 Coins. O jogo simulado não recebeu mensagens de compra. Esses testes confirmam o funcionamento dos controles e a persistência das configurações.
- **Ficaram sem teste de execução** as compras manuais e automáticas, a disputa de uma oferta, a reposição real na loja, o consumo de saldo, o incremento por compra, os benefícios VIP e os pagamentos de apoio. Nenhum ajuste do Sniper instalado no Hubzy foi alterado.

## Cobertura funcional

| Recurso observado no Sniper | Caminho ou limite na Rotom Desk |
| --- | --- |
| Controle geral, saldo e vagas por plano | **Guia → Radar → Alertas** permite pausar todos os avisos ou uma regra. São 30 regras locais. O saldo para a reposição é informado manualmente. |
| Busca por nome, categorias, tetos independentes e quantidade | **Alertas** aceita Pokémon e itens. A quantidade limita cada simulação. Em branco, usa o lote conhecido. Não há contador de compras acumuladas nem plano VIP. |
| Shiny, P5 e nota com teto por moeda | Crie regras separadas para aceitar qualquer um dos critérios ou marque vários na mesma regra para exigir todos. O menor teto aplicável prevalece em cada moeda. Há filtros de IV total, nível, TM AoE e Z-Move. |
| Excluir Outland | O filtro exige origem explicitamente externa a Outland. A disponibilidade desse campo no mercado ao vivo continua sem confirmação. Quando a origem falta, o filtro exclui a oferta. |
| Gestão de regras, avisos e mudanças de teto | **Editar**, **Pausar**, **Testar** e **Excluir**. **Atividade** conserva 30 avisos e as últimas 100 alterações. O teste compara o catálogo local sem gravar um alerta. |
| Catálogo da comunidade e detalhe por moeda | **Catálogo** agrupa as últimas leituras de 24 horas, permite filtrar, marcar e comparar ofertas, calcular totais e preparar um alerta. A coleta é opcional. A leitura pode estar desatualizada. |
| Anúncios próprios e identificação do vendedor | **Marcados por mim** mostra favoritos locais. O catálogo não armazena o vendedor. O comprador opcional confere o vendedor exibido no jogo durante a tentativa. |
| Comprar e Auto-Snipe | A Feira mantém carteiras virtuais. No pacote Hubzy, [Compras](uso.md#compras-automáticas-no-hubzy) admite uma tentativa por ativação no RMT aberto, com orçamento e reserva explícitos. |
| Reposição de bolas, poções e revives | **Radar → Simular** calcula necessidade, quantidade acessível e saldo final por prioridade. Confira os preços antes de usar. No Hubzy, a reposição contínua do Market acompanha as três categorias juntas com mínimo e quantidade final por item. |
| Novidades, apoio e benefícios de assinatura | São específicos do produto de referência. A Rotom Desk conserva os próprios canais de documentação e apoio. |

## Como reproduzir sem usar a conta

Abra a [demonstração offline](../index.html), entre em **Guia → Radar → Catálogo** e procure Leaf Stone. Abra o grupo, compare Coins e Gemas, selecione **Preparar alerta** e depois **Criar alerta**. Clique em **Testar** na regra. Com os dados de exemplo, os menores preços são 58.000 Coins por unidade para seis unidades e 12 Gemas por unidade para quatro unidades. Recarregar a demonstração apaga as mudanças feitas nela.

Os [testes das regras](../tests/guide.test.js) cobrem tetos concorrentes, filtros incompletos e reserva de saldo. O [teste integrado no Chrome](../scripts/test_chrome.cjs) usa respostas simuladas para verificar a navegação, os totais, as marcações, os avisos e a persistência.

O [teste do comprador do Hubzy](../scripts/test_buyer.cjs) exercita pedidos simulados e bloqueios em um perfil temporário. Não foi realizada compra na conta do jogo.
