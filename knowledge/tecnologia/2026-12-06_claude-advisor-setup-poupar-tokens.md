---
id: AC44A4C548AC2A14C11397E585B2760C
date: 2026-12-06
category: Tecnologia
topic: Claude Code
title: Advisor setup para poupar tokens no Claude Code (Sonnet, Opus, Haiku)
type: instagram
source: https://www.instagram.com/reel/Dgis35ShrZf/
tags: [claude-code, tokens, advisor, opus, sonnet, haiku, subagentes, custos, transcript]
transcript: yes
---

## Resumo
Reel de @studyingwithjake sobre como gastar menos limite de uso no Claude Code com o "advisor setup" da Anthropic: o Sonnet escreve e corre o código, o Opus entra só nas partes difíceis e o Haiku faz as tarefas pequenas dos sub-agentes. O autor diz que isto corta o uso em cerca de 50%. O guia completo é enviado a quem comentar "TOKENS".

## Conhecimento
Passos (conforme o vídeo):
1. Define o Sonnet como modelo principal: no Claude Code, `/model` e escolhe Sonnet. Ele passa a escrever e correr todo o código.
2. Ativa o advisor com Opus: em vez de só correr o Claude Code, escreve `/advisor` e escolhe Opus (o comando é o que o vídeo indica; confirmar no Claude Code). O Opus não mexe no código normal; intervém só em: escrever o plano, corrigir um erro que se repete e rever o trabalho no fim.
3. Define o modelo dos sub-agentes como Haiku nas definições do Claude Code. Pesquisar ficheiros e ler páginas web corre no modelo mais barato.

Resultado pretendido: o Opus só corre nas partes que importam; o resto vai para Sonnet e Haiku, em vez de pagar preço de Opus por tudo.

Notas: a legenda diz "Sonnet codes, Opus plans"; o vídeo precisa que o Opus só intervém nos momentos difíceis. Publicado a 4/12/2026.

## Nota original
> https://www.instagram.com/reel/Dgis35ShrZf/?lqvp=MTB1OTV6cWlpdXNxZw==
