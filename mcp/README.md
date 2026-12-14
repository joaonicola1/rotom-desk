# Mercado e conta da Rotom Desk no T3 Code

Este servidor MCP local consulta os registros da **Feira** no Hubzy para macOS. Ele lê ofertas e vendas, calcula estimativas e simula trocas. Não abre o jogo, não controla a conta e não envia ordens. O Hubzy continua responsável por coletar dados. Uma consulta não força a atualização da vitrine.

## Instalação e uso

1. Instale a Rotom Desk em `~/Library/Application Support/Rotom Desk/Hubzy`. No jogo, habilite a coleta de anúncios e vendas da Feira.
2. Use Node.js 22 ou mais recente. Na raiz deste repositório, rode `npm ci --prefix mcp --ignore-scripts`. O pacote de LevelDB deve ter binário pré-compilado para a máquina.
3. No T3, registre o MCP **rotom-desk** apenas no projeto desejado. Para um agente T3, a operação é `t3_mcp_server_update` com o `projectId`, um `command` apontando para o executável de Node e o caminho absoluto de `mcp/server.cjs` como único argumento. Obtenha os dois caminhos com `node -p 'JSON.stringify([process.execPath,require("node:path").resolve("mcp/server.cjs")])'`. Prefira o caminho estável do executável, inclusive ao usar fnm.
4. Se houver mais de uma conta com a extensão, configure a variável **ROTOM_PARTITION** no servidor com o nome da pasta `acc_…` em `~/Library/Application Support/Hubzy/Partitions`. A escolha fica na configuração local do projeto. Nenhuma ferramenta recebe caminhos ou chaves de armazenamento.
5. Confirme com `t3_mcp_servers_read` no projeto e consulte `rotom_status`. Se a sessão atual ainda não listar o servidor, o cliente `node mcp/query.cjs` usa as mesmas ferramentas pelo transporte stdio. A descoberta no T3 pode exigir uma nova sessão do agente. Para remover o registro, use a mesma operação de cadastro com `server: null` no projeto.

## Perguntas e ferramentas

| Pergunta | Ferramenta |
| --- | --- |
| Quanto rendeu a madrugada? | `rotom_estrategia` com `area` igual a `farm`, `de` e `ate` |
| Quais duplicatas posso avaliar para venda? | `rotom_estrategia` com `area` igual a `colecao` e `funcao` igual a `sale` |
| Como está minha formação desde a última leitura? | `rotom_conta` com `area` igual a `pvp` |
| Quando a Feira atualizou a base? | `rotom_status` |
| Quais Lucario custam até 90 milhões de Coins? | `rotom_ofertas` |
| Qual a média das Water Stones vendidas em sete dias? | `rotom_vendas` |
| Quais lotes em Gemas cobrem a comissão e deixam ao menos 5%? | `rotom_revenda_itens` |
| Quem pode substituir um dos titulares sem piorar a cobertura total? | `rotom_upgrades` |

As buscas por nome são exatas e ignoram acentos e maiúsculas. A moeda padrão é Coins. Use `"moeda":"Gemas"` para a outra moeda. Ofertas e vendas de itens usam preço por unidade. A média das vendas divide o total negociado pela quantidade. As janelas são calculadas na leitura, em tempo corrido, e os horários de saída usam UTC. Para paginar, envie `proximoInicio` como `inicio`. O limite padrão é 10, com máximo de 40 por página.

```sh
node mcp/query.cjs rotom_status
node mcp/query.cjs rotom_revenda_itens '{"saldo":1000,"retornoMin":5}'
node mcp/query.cjs rotom_revenda_itens '{"saldo":1000,"nome":"Common Bicycle","incluirDescartes":true}'
node mcp/query.cjs rotom_ofertas '{"nome":"Lucario","teto":90000000,"nivelMin":800,"ivMin":120,"ordem":"pvp"}'
node mcp/query.cjs rotom_vendas '{"tipo":"item","nome":"Water Stone","dias":7}'
node mcp/query.cjs rotom_upgrades '{"equipe":[{"nome":"Venusaur","nivel":1400},{"nome":"Charizard","nivel":400},{"nome":"Tyranitar","nivel":620},{"nome":"Garchomp","nivel":355},{"nome":"Gyarados","nivel":460}],"vagas":["Gyarados"],"nivelTreinador":1400,"saldo":100000000,"minutos":1440}'
```

**A equipe, as vagas, o saldo e o nível do treinador são entradas da simulação.** O exemplo é ilustrativo. O radar usa o mesmo motor da extensão e retorna uma linha por anúncio com a melhor vaga permitida. Ordena pela variação de cobertura, tipos perdidos, preço e nota. O poder estimado é uma coluna independente. O padrão de upgrades é uma hora, 100 milhões de Coins, nível mínimo 800, nota mínima 3,5 e IV mínimo 100. A busca geral de ofertas cobre 24 horas. Ambas aceitam até sete dias. O histórico cobre até 30 dias, conforme os dados locais disponíveis.

A consulta `rotom_revenda_itens` usa o [radar de Gemas](../docs/farm-e-itens.md#radar-de-itens-em-gemas) com o saldo de simulação informado. Aceita retorno mínimo de 0 (qualquer lucro positivo), 5, 10 ou 20 por cento. O padrão é 5%. A opção `incluirDescartes` mostra também os motivos de exclusão. A consulta usa apenas dados públicos e exclui anúncios marcados como próprios pelo jogo. O painel do Hubzy também considera a lista de **Meu mercado**. Para carregar a nova ferramenta, o cliente precisa iniciar uma nova conexão MCP.

A partir do Hubzy 2.2, quando há uma leitura mais nova do item em Gemas, `rotom_ofertas` deixa de listar os anúncios ausentes dessa página. Para consultar um anúncio antigo pelo número, use o parâmetro `anuncio` dentro da janela de tempo desejada.

## Resumo pessoal opcional

Cada pessoa usa sua instalação do Hubzy e seu próprio processo MCP local. Na versão 1.1 do servidor, as ferramentas pessoais exigem o nome exato do treinador na variável **ROTOM_TRAINER** do processo. Configure essa variável apenas no cliente autorizado e em um ambiente privado. Se houver mais de uma partição nesta máquina, selecione também **ROTOM_PARTITION**. Um cliente sem vínculo só consulta o mercado. O argumento opcional `treinador` serve para conferir o vínculo. Informar outro nome falha antes da leitura dos arquivos.

1. Em **Guia → Minha conta**, marque **Compartilhar resumo com IA via MCP** para permitir `rotom_conta`.
2. Para permitir `rotom_estrategia`, marque também **Compartilhar também o relatório estratégico**. A autorização antiga do resumo não libera a estratégia. As duas opções começam desligadas. Desmarcar o resumo desliga ambas.
3. Após atualizar o servidor, reinicie as conexões MCP antigas. As permissões são conferidas a cada nova consulta. Os dados ficam no perfil local. O nome configurado delimita um processo e não é uma senha. Clientes que usam a mesma configuração autorizada podem consultar o mesmo treinador. Use usuários do sistema separados em computadores compartilhados. Não exponha o servidor em rede nem compartilhe o processo entre pessoas.

Exemplos locais com o nome fictício Exemplo e uma conexão de leitura já autorizada.

```sh
ROTOM_TRAINER=Exemplo node mcp/query.cjs rotom_conta '{"area":"resumo"}'
ROTOM_TRAINER=Exemplo node mcp/query.cjs rotom_estrategia '{"area":"diario"}'
ROTOM_TRAINER=Exemplo node mcp/query.cjs rotom_estrategia '{"area":"colecao","funcao":"project"}'
ROTOM_TRAINER=Exemplo node mcp/query.cjs rotom_estrategia '{"area":"investimento","modo":"pvp","moeda":"Coins","orcamento":100000000}'
```

- `resumo` apresenta o último saldo, a formação mais recente, a farm, o sniper e sugestões. `patrimonio` detalha as leituras parciais, o histórico de saldos, estoques e anúncios brutos. Os horários de `rotom_conta` são milissegundos Unix.
- `pvp` estima os resultados da semana desde a leitura de cada formação pelo Sniper. `farm` lista até 12 medições e a hunt com melhor equilíbrio em condições comparáveis. `sniper` mostra os limites e até 40 alertas sem autorização aplicável. Uma oferta pode já ter saído.
- O resumo omite tokens, IDs dos Pokémon, contrapartes e mensagens do jogo. O servidor é local e de leitura. Cada cliente pode enviar os dados consultados ao provedor de IA. Desmarcar o controle bloqueia novas consultas sem apagar as respostas já recebidas.

### Relatório estratégico

A ferramenta `rotom_estrategia` compartilha o cálculo do [relatório do Hubzy](../docs/uso.md#relatório-diário). Os horários são milissegundos Unix. O padrão cobre o dia atual em Brasília. Aceita `de` inclusivo e `ate` exclusivo, em minutos inteiros nos últimos sete dias. Omitir o fim consulta até agora. Só farm, partidas e oportunidades são filtrados por período.

- `diario` reúne os resumos, três oportunidades e sugestões. Informe um orçamento para incluir a simulação.
- `farm` soma os intervalos registrados desde a versão 2.7 e separa as condições da hunt.
- `times` mostra resultados estimados por formação, equipe atual, planos e inscrições lidas.
- `colecao` permite filtrar por `nome` e `funcao` entre `active`, `reserve`, `project`, `hold`, `review`, `sale` e `discard`. Use `inicio` e `limite` para paginar. São indicações para revisão.
- `sniper` detalha o sinal e a última leitura por moeda. `oportunidades` ordena por ganho os avisos antigos e as tentativas sem confirmação enviada.
- `investimento` exige `orcamento` inteiro positivo. Escolha `Coins` ou `Gemas` em `moeda` e `pvp`, `amador`, `showdown` ou `mundial` em `modo`. Simula alternativas individuais, sem emitir ordens ou alterar a autorização do sniper.

## Limitações e privacidade

- Um anúncio observado pode ter sido retirado. A coleta recente indica uma atualização da Feira nos últimos dois minutos. Cada linha tem sua própria idade. O histórico de vendas pode ter lacunas. Sempre confira a oferta no RMT antes de uma compra.
- O histórico não liga a venda ao ID do anúncio. Por padrão, excluímos ofertas de Pokémon com venda posterior de mesma espécie, preço, moeda, nível, qualidade, nota, potência, seis IVs e extras compatíveis. Com `incluirVendasCompativeis` em `rotom_ofertas` é possível auditar essa hipótese. A ausência de um anúncio nunca prova venda.
- O cálculo de poder usa a tabela de espécies do Guia e os números dos golpes. A estimativa desconsidera passivas e penalidades individuais. Fica indisponível com dados insuficientes, refino, Z-Move ou formas fora da cobertura. Mudanças nas regras do jogo e arredondamentos podem criar divergências.
- O servidor só usa stdio. Copia os arquivos de dados do LevelDB da **extensão Rotom Desk** para uma pasta temporária privada e abre somente a cópia. Isso evita bloquear o banco original. A cópia transitória pode incluir preferências da própria extensão. Cada consulta seleciona os registros da Feira ou o resumo pessoal autorizado e retorna apenas os campos definidos no código. O servidor descarta a cópia ao concluir a leitura, inclusive em caso de erro. Não abre o armazenamento de sessão do jogo. Se o banco mudar durante a cópia, repete a leitura até três vezes.
- O formato do cache e o identificador derivado do caminho da extensão são detalhes locais do Hubzy. Uma mudança nesses formatos pode exigir adaptação. A configuração não altera o pacote da loja nem a instalação do Hubzy.

## Verificação e dados

Execute `npm --prefix mcp test` e `node --test tests/upgrades.test.js`. Os testes usam bancos temporários e o protocolo MCP. O cliente de terminal permite verificar a integração com o perfil local.

As fórmulas numéricas foram conferidas na versão 1.542.6 do [PokéIdle](https://pokeidle.io/app), nas regras de [poder de arena](https://pokeidle.io/shared/ginasios.mjs), [qualidade e potência](https://pokeidle.io/shared/nota-pokemon.mjs) e [lendários](https://pokeidle.io/shared/mistico.mjs). A tabela compacta em `moves.json` vem da mesma edição do [simulador comunitário](https://pokeidle-ferramentas.pages.dev/hunt) usada pelo [Guia](../docs/creditos.md). Para reconstruí-la, use `python3 mcp/build_moves.py < simulador.html`. A geração verifica a data e a lista da Pokédex local. Nenhum script remoto roda nas consultas.
