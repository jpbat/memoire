---
id: AC3DF351341D782B6F232AA326B23A7A
date: 2026-10-16
category: Jogos
topic: Assetto Corsa
title: DLSS 5 – tutorial detalhado para Assetto Corsa (com True Vision)
type: video
source: https://youtu.be/kb_yJOaU064
tags: [assetto-corsa, dlss, reshade, graficos, simracing, true-vision, true-motion, content-manager]
transcript: yes
---

## Resumo
Tutorial em inglês do canal CHILL N RACE para instalar DLSS 5 (via ReShade) e o filtro gráfico "True Vision" no Assetto Corsa, com uma câmara de primeira pessoa realista ("True Motion"). Serve para gráficos mais realistas no simulador; exige o jogo original e uma placa NVIDIA.

## Conhecimento
**Pré-requisitos e base**
- Instalar o Content Manager e apontá-lo à pasta raiz do Assetto Corsa. É preciso uma cópia legítima do jogo.
- Custom Shaders Patch (CSP): necessário para ter chuva (o jogo base não tem). O vídeo diz que custa cerca de 1 USD. Instala-se extraindo os ficheiros para a pasta raiz.
- Pure (cerca de 1 USD): obrigatório, porque o filtro de pós-processamento não funciona sem ele. Instala-se da mesma forma.
- Content Manager > CSP > Weather FX > Weather Style: escolher "Pure LCS". O "Pure Gamma" usa iluminação linear; o LCS é não linear e é o que dá mais margem para o filtro.
- Definições recomendadas: Extra FX, Lighting FX, Particle FX e Smart Shadows, e depois Assetto Corsa > Video. Os valores exatos aparecem só no ecrã do vídeo.

**DLSS 5**
- Instalar a aplicação RHI (é a usada no vídeo para instalar o ReShade), abrir, escolher Assetto Corsa e carregar em Install.
- Descarregar os ficheiros DLSS 5 da versão certa para a placa gráfica e copiá-los para a pasta raiz do jogo.
- Content Manager > CSP > Adjustments: ativar o upscaling. Método: "NVIDIA DLSSV3". Preset DLSS: "M" (evita artefactos e ghosting do DLSS3 do próprio jogo). Qualidade à escolha.
- Sem ativar o upscaling no Content Manager, o DLSS 5 não funciona.

**True Vision (filtro) e True Motion (câmara)**
- True Vision: filtro com calibração de cor baseada em referências reais, vários presets de olho de peixe (fisheye) personalizáveis e uma vinheta dinâmica cuja intensidade depende da velocidade. O vídeo diz que ainda está em desenvolvimento.
- True Motion: script de câmara em primeira pessoa (NeckFX) que simula forças G, peso da cabeça, inércia, amortecimento, rolamento da carroçaria, peso do carro e compressão da suspensão de cada roda. O NeckFX normal é só um sistema de suavização.
- Instalação do True Motion: CSP > Cockpit Camera > NeckFX > Reset e ativar; em Script, escolher "True Motion".

**No jogo**
- Canto superior direito, All Apps > Pure Config > Activate.
- All Apps > Post Processing Filter > escolher "True Vision". As definições do filtro estão na app PurePP.
- Onboard Settings: usar os valores mostrados no vídeo.
- Atalhos: Ctrl mostra uma linha vertical no centro do ecrã; F1 muda para primeira pessoa; F9 esconde elementos da interface; F11 esconde o retrovisor virtual.
- Para ativar o DLSS 5: tecla Home abre o ReShade > separador Add-ons > ativar "DLSS5 Neural Rendering".

**Notas**
- O vídeo diz que o DLSS 5 sai oficialmente a 3 de setembro e que o método pode mudar. As atualizações são publicadas no Discord do canal.
- Extra: mapa "ShoeToko" (nome como transcrito), num servidor SRP oficial e gratuito, com instruções no site. Também o "SRP modern skin", de C13 Aegis, para texturas e iluminação melhores.

## Nota original
> https://youtu.be/kb_yJOaU064?is=aQNebNN46nIv5c79
