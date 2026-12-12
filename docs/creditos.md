[← Rotom Desk](../README.md)

# Imagens, dados e créditos

A Rotom Desk é um projeto independente de portfólio. PokéIdle, Hubzy e Pokémon pertencem aos respectivos responsáveis. O projeto não tem vínculo oficial com eles.

## Material visual

A capa combina a captura de gameplay da [página oficial do PokéIdle](https://pokeidle.io/) com uma captura do painel da Rotom Desk. A composição ilustra a integração. A interface do jogo publicada no site pode ser diferente da versão atual.

| Recurso | Origem |
| --- | --- |
| Jogo em uma hunt na floresta | [Gameplay oficial](https://pokeidle.io/midia/gameplay-poster.jpg) |
| Ícone de Poké Bola | [PokéIdle · ball-poke.png](https://pokeidle.io/midia/ball-poke.png) |
| Ícone de Coins | [PokéIdle · moeda-ouro.png](https://pokeidle.io/midia/moeda-ouro.png) |
| Ícone do PvP | [PokéIdle · menu-pvp.png](https://pokeidle.io/midia/menu-pvp.png) |
| Telas da extensão | Capturas da [demonstração local](../index.html) e do popup, com valores de exemplo |

O nome e as imagens do jogo são usados para identificar a plataforma e contextualizar o projeto. Os arquivos da apresentação ficam separados do pacote instalável. A atribuição não concede uma licença sobre o material de terceiros.

## Dados

A base de referência reúne atributos e preços de vendas públicas da Tabela de preços do PokéIdle. O repositório inclui a série tratada, modelos de quantis e métricas agregadas. Os nomes dos compradores e vendedores não integram essa série. A carteira, o estoque e o ranking exibidos nas imagens da extensão são exemplos fictícios.

A instalação particular e os históricos de migração ficam fora deste pacote. Compartilhe apenas o pacote de portfólio. Não substitua a pasta pública por uma cópia do perfil instalado.

## Guia de hunts e times

O catálogo usa os fatos numéricos de 1.248 espécies e 1.031 áreas do [simulador comunitário](https://pokeidle-ferramentas.pages.dev/hunt), cuja base é de 19/10/2026. A página foi conferida em 12/12/2026. O gerador seleciona nomes, tipos, estatísticas base, tipos de golpes, níveis e XP. O motor de classificação e o treino de duelos são implementações próprias.

A matriz e os critérios de alcance, shiny e taxas foram conferidos na [Poképédia do jogo](https://pokeidle.io/app), exportada em 11/12/2026, nos capítulos **Tipos: forças e fraquezas**, **PvP Ranqueado**, **Shiny** e **Todas as taxas**. Para recriar o catálogo, execute `python scripts/build_dex.py simulador.html tipos.txt`, usando uma cópia da página e o capítulo de tipos em UTF-8. Reconfirme as áreas no mapa depois de atualizações.
