# Rotom Desk · Chrome Web Store

Candidata 1.6.0 em português do Brasil. Use apenas o ZIP com sufixo **Chrome** em [Enviar novo item](https://chrome.google.com/webstore/devconsole). O ZIP **Loja** é material de apoio. A visibilidade sugerida para a primeira rodada é **Não listado**. Um link não listado pode ser instalado por qualquer pessoa que o receba e passa pela revisão da Google.

## Ficha da extensão

**Nome** — Rotom Desk

**Resumo do manifesto** — Painel para PokéIdle. Monte seu time, simule revendas, acompanhe preços, estoque de bolas e ranking PvP.

**Descrição para a loja**

Monte seu time no PokéIdle, compare confrontos e acompanhe o mercado na mesma barra. Escolha Pokémon por nome ou tipo e identifique quais rivais seu elenco consegue enfrentar com vantagem.

• Guia — compare coberturas de tipos e fileiras de até cinco Pokémon. Experimente um duelo simplificado contra espécies que você escolher. O resultado é uma estimativa de treino.

• Feira — teste uma revenda de Pokémon ou itens em Coins numa carteira fictícia. Compare quatro estratégias de margem pelo lucro simulado por hora e pelo capital em estoque. A extensão não compra, não vende e não entra em sorteios reais.

• Avaliar venda — compare preços em Coins e Gemas, revise as vendas semelhantes e calcule quanto sobra após os custos.

• Alertas — crie alertas por nome, moeda, preço unitário, nota mínima e shiny. Veja anúncios observados em Coins ou Gemas e o histórico coletado em ambas as moedas. Uma oferta observada pode já ter saído da vitrine.

• Bolas e PvP — planeje a reposição de Ultra e Beast Balls, acompanhe o corte do ranking mensal e consulte partidas recentes.

Entre no PokéIdle pelo Chrome e procure a barra acima de Automações. O Guia também abre em outra aba pelo ícone da extensão. As consultas globais de mercado são opcionais e continuam com a barra recolhida quando ativadas. O painel PvP consulta o ranking mensal. Expanda as partidas para consultar o Tracker com seu apelido. Ative o monitoramento opcional para manter as duas consultas com o painel fechado. As preferências e os históricos ficam no perfil local. Projeto de fã gratuito e independente, sem vínculo oficial com PokéIdle ou Pokémon.

## Recursos para enviar

- Ícone em `extension/icons/desk-128.png`.
- Imagens de 1280 × 800 em ordem de 01 a 05. O painel à direita usa a interface real com dados de demonstração. Imagem promocional opcional de 440 × 280.
- [Página do projeto](https://github.com/joaonicola1/rotom-desk) e [suporte](https://github.com/joaonicola1/rotom-desk/issues).
- [Política de privacidade](https://github.com/joaonicola1/rotom-desk/blob/main/docs/privacidade.md). Verifique o acesso público sem login antes de enviar.

## Privacidade e permissões

**Propósito único** — Ajudar o jogador a planejar e acompanhar sua progressão em PokéIdle com dados de jogo e simulações locais.

| Campo | Justificativa |
| --- | --- |
| storage | Salva ajustes, registro de sessões, times, estatísticas, alertas e carteira virtual neste perfil. |
| unlimitedStorage | Leituras de mercado e vendas ao longo do tempo podem ultrapassar a cota padrão. O coletor aplica um teto próprio de 50 MB e o histórico de vendas tem teto de 20 MB. |
| Acesso à página | Os scripts atuam em `https://pokeidle.io/app*` para mostrar a barra, observar os contadores e o ranking e consultar ofertas e vendas pela sessão quando habilitado. |
| Código remoto | O JavaScript, a tabela de tipos e os modelos são empacotados. Apenas dados do jogo são consultados em execução. |

Revise as declarações de dados no formulário vigente. O apelido é um identificador usado para o Tracker. Há leitura do conteúdo da página, registros de jogo, anúncios públicos e interações com as ferramentas. Não declare ausência de tratamento de dados. O projeto não solicita senhas, dados de cartões ou credenciais de pagamento. A extensão não vende dados e não contém publicidade.

## Instruções de revisão

1. O Guia funciona sem login pelo ícone da extensão. Em **Meu elenco**, clique em **Ver exemplo** e **Salvar e ver time**. Confira a formação sugerida em **Time**. Expanda o elenco e pesquise por tipo ou espécie.
2. Para a integração completa, abra [PokéIdle](https://pokeidle.io/app) com um perfil de teste permitido pelo jogo. A barra aparece dentro do jogo após a entrada. Mantenha a sessão principal do autor privada. Informe eventual acesso de revisão somente no campo privado do painel da loja.
3. Abra **Feira → Coleta** para ativar a coleta. Feche a vitrine do jogo durante a leitura. Desmarque os controles após o teste. Uma regra de preço não inicia compras.
4. Em **PvP**, expanda o Tracker para consultar partidas públicas. A ausência de partidas é possível.
5. Confira o uso com uma sessão autenticada antes de liberar a extensão para todos. Revise o cadastro de desenvolvedor, o contato, as declarações e os direitos de distribuição dos recursos usados.

## Apoio voluntário

O popup contém um link opcional **Me pague um café**. Deixe `supportURL` vazio em `extension/support.js` até confirmar o perfil público do autor. São aceitos perfis HTTPS no GitHub Sponsors, livepix.gg, ko-fi.com, buymeacoffee.com e apoia.se. Confirme com o provedor se o caso de uso exige autorização prévia. Não inclua chave Pix, CPF ou credenciais no pacote. O link abre por clique, sem parâmetros de rastreamento. O apoio não libera recursos. Refaça o ZIP e teste o destino após configurar.

## Reprodução

Com Python 3.11+, Node 22+, Google Chrome e `playwright-core@1.66.0` disponível no caminho de módulos, execute a partir da raiz do projeto.

```sh
python scripts/build_demo.py
node scripts/store_images.cjs
python scripts/build_store.py
node scripts/test_chrome.cjs
```

O empacotador usa uma lista de arquivos do projeto público. Os dois ZIPs saem um nível acima da raiz. O teste aceita a variável `ROTOM_EXTENSION` com o caminho de um ZIP já extraído. Usa um perfil temporário, páginas simuladas e uma conexão de jogo local. Não utiliza a sessão do jogador.

[Regras da loja](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Imagens](https://developer.chrome.com/docs/webstore/images) · [Distribuição](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)
