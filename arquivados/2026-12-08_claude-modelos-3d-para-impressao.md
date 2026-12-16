---
id: AC59B8844F4E97074AC82496A2CB83DF
date: 2026-12-08
category: Tecnologia
topic: Impressão 3D
title: Claude a criar modelos 3D para impressão (repositório GitHub gratuito)
type: instagram
source: https://www.instagram.com/reel/DgnixzziGLa/
tags: [claude, claude-code, impressao-3d, modelacao-3d, github, ia]
transcript: yes
---

## Resumo
Reel de Instagram da conta Tiarnan (AI Automation) que apresenta um repositório GitHub gratuito que permite criar objetos em 3D com o Claude e enviá-los diretamente para uma impressora 3D. Segundo o próprio post, o repositório já tinha quase 10 000 gravações em três dias. Para receber o link do repositório, o autor pede que se comente "PRINT" no post (o nome do repositório não é dito no vídeo).

## Conhecimento
- Fluxo descrito: diz-se ao Claude, em texto, o que se quer (exemplo do vídeo: "uma caneca de café com uma pega grande").
- O Claude constrói o modelo em 3D à vista: molda a chávena, esvazia o interior e acrescenta a pega.
- Verifica se as paredes têm espessura suficiente para impressão.
- O modelo segue depois diretamente para a impressora 3D para ser impresso.
- **Repositório (enviado pelo autor por DM): Forma, entretanto renomeado Sculta**: https://github.com/wrong-nebula/sculta (o link antigo `wrong-nebula/forma` redireciona). Verificado a 2026-12-08:
  - Motor de modelação 3D em Rust puro, feito para agentes de IA; alternativa leve ao Blender headless (cerca de 1,7 MB contra 953 MB). Licença GPL-3.0, gratuito.
  - Integra-se no Claude Code como servidor MCP com 4 ferramentas (`eval`, `inspect`, `tx`, `export`) ou como CLI. Instalação mais simples: `npx -y sculta-3d` (precisa de Node 18+).
  - Exporta `.3mf` e `.stl` (para a app da impressora), `.glb`, `.step` e `.obj`. Verifica que a peça é estanque e mede a espessura mínima das paredes. Usar `units("mm")` para impressão 3D.
  - Faz pré-visualizações PNG em 4 vistas e desenhos técnicos SVG com cotas, sem GPU.
  - Prompt de teste do autor: "Make me a coffee mug with a big handle, check the walls are thick enough, and export it as a 3MF file."
  - Repo criado a 2026-12-02, com ~13,8 mil estrelas em 6 dias. Os benchmarks (3,5× menos tokens e mais acertos do que o Blender) são do próprio autor e não foram verificados.
  - Instalação sugerida: colar no Claude Code uma instrução para ele descarregar e seguir `docs/agent-setup.md`. Lido a 2026-12-08: pede confirmação antes de mexer em configurações e não instala nada sem perguntar. Mesmo assim, como é um ficheiro remoto que pode mudar, convém lê-lo antes de o mandar executar.
  - Só vale a pena com uma impressora 3D, ou para gerar modelos/visualizações 3D a partir de texto.
- Ligação com outros itens da base: ver também a categoria Impressão 3D e o item de Claude para modelos 3D de design de interiores (2026-12-06).
- Nota: a transcrição é automática (em inglês) e os números (quase 10 000 gravações, três dias) são os que o autor afirma.

## Nota original
> https://www.instagram.com/reel/DgnixzziGLa/?jplx=MWNrYmE1ZjZpMHE0dg==
