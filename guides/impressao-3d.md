---
topic: Impressão 3D
category: Tecnologia
items: 6
updated: 2026-12-12
---

# Impressão 3D: o que guardei

Dicas de slicer (acabamento, suportes, calibração), uma nota de firmware, um modelo para imprimir e os preços de filamentos da Black Friday da EVOLT. A maior parte é para Bambu Studio / OrcaSlicer.

## Acabamento da superfície (ironing)
- O "Ironing" (passar a ferro / engomagem) existe no OrcaSlicer, Bambu Studio, PrusaSlicer e Cura: depois da última camada plana, o bico passa de novo sobre o topo sem subir e liberta um fio mínimo de plástico que fecha as linhas. ([fonte](https://www.instagram.com/reel/Dgfm2jvB9_l/))
- O padrão antigo (10% de fluxo a 30 mm/s) está mal regulado para as impressoras rápidas atuais: o topo sai seco e arranhado. ([fonte](https://www.instagram.com/reel/Dgfm2jvB9_l/))
- Valores sugeridos para PLA: fluxo de ironing 22% a 30%, velocidade 60 a 80 mm/s, espaçamento 0,15 mm. ([fonte](https://www.instagram.com/reel/Dgfm2jvB9_l/))

## Calibração
- Três testes por esta ordem: ironing → fluxo da primeira camada (initial layer flow) → fluxo da camada superior (top surface flow ratio). Imprime cada teste, escolhe o melhor resultado e mete o valor no slicer. ([fonte](https://www.instagram.com/reel/Dee3pIrPENG/))
- Teste de ironing (descarregar em printpal.io): o número da esquerda do melhor resultado vai para a velocidade de ironing; o número de baixo vai para o flow do ironing. ([fonte](https://www.instagram.com/reel/Dee3pIrPENG/))
- Os valores de ironing do reel de calibração são medidos na tua impressora, por isso complementam (e podem substituir) os valores genéricos da secção anterior. ([fonte](https://www.instagram.com/reel/Dee3pIrPENG/))

## Suportes
- Usar suporte "árvore orgânica" (tree support): toca na peça só com as pontas e sai mais fácil. Suportes mais grossos são mais difíceis de tirar. ([fonte](https://www.instagram.com/reel/DgahdmRNiE7/))
- Subir a interface para 3 camadas: funciona como bandeja e a face de baixo sai mais lisa. ([fonte](https://www.instagram.com/reel/DgahdmRNiE7/))
- Distância Z superior (o que mais influencia): com 0,08 mm (perfil Bambu Studio) a face sai lisa, mas o suporte cola e pode arrancar pedaços da figura. Se acontecer, subir uma camada para 0,16 mm: o suporte sai inteiro, com a face de baixo um pouco menos lisa. No OrcaSlicer o parâmetro tem o mesmo nome. ([fonte](https://www.instagram.com/reel/DgahdmRNiE7/))

## Firmware
- Atualização local do firmware "extended" 2.0.0 (build paxx12-24) numa impressora da série U1: no ecrã, Settings → About → Firmware Version → Local Update, e escolher `U1_extended_2.0.0-paxx12-24_upgrade.bin`. ([fonte](nota no WhatsApp))
- Não desligar a impressora durante a instalação: pode ficar inoperante. É um firmware de terceiros (não oficial). ([fonte](nota no WhatsApp))

## Filamentos e peças (preços Black Friday EVOLT)
- Campanha de 1 a 30 de novembro, já terminada: os preços podem estar desatualizados. ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))
- Bambu Lab 1 kg com bobina: PLA Basic Black 20,99 € (a partir de 11,12 €); PETG HF Black 25,99 € (a partir de 13,77 €); PLA Matte Charcoal 20,99 € (a partir de 11,12 €). Também PLA Basic Jade White e PLA Matte Ivory White a 20,99 €. ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))
- Bambu Lab refill (sem bobina): PETG Basic Black 16,99 € (a partir de 9 €); PLA Basic Black, Jade White e Matte Charcoal 17,99 € (a partir de 9,53 €). ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))
- Outras marcas, 1 kg: PETG Black Professional Lab 9,99 €; PLA Azurefilm 17,05 €; Polymaker Polyterra PLA 14,99 €. ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))
- Acessórios AIMSOAR baratos: bicos 0,4 mm (latão ~1 €, aço inox 1,30 €), tubo PTFE 10 cm 0,59 €, termistor NTC 100K 1,60 €, ventoinha blower 5015 24V 6 €, kit hotend 24V 11 €, mola de nivelamento 0,75 €. ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))
- "Envio 24H" = entrega em 24h; "Pré-reserva" = ainda sem stock. ([fonte](https://evolt.pt/categoria-produto/black-friday/?ts_ordem=_price_asc&ts_category_slugs=filamentos-3d&ts_stock_status=instock&ts_brand=Bambu+Lab))

## Modelos para imprimir
- Prateleira modular para secretária, add-on todo impresso e aparafusável (MakerWorld, modelo 1149456). Pelo nome: sem peças compradas, modular, fixa-se com parafusos. ([fonte](https://makerworld.com/en/models/1149456-modular-desk-shelf-fully-printed-screwable-addon))

## Por verificar
- Preços EVOLT: o primeiro valor parece o preço normal e o "A partir de" o preço da campanha ou de variantes, mas não é certo; o excerto acaba a meio da lista (sem preços das impressoras A1 Mini, H2C, H2D).
- Firmware: o texto não indica o modelo exato; "U1" sugere a Snapmaker U1, não confirmado. Também não está dito onde guardar o `.bin`.
- Prateleira MakerWorld: a página deu HTTP 403, por isso faltam dimensões, material (PLA/PETG), número de peças, parafusos e impressoras compatíveis.
- Ironing: os valores do vídeo vieram de uma transcrição com erros (usada a legenda); o reel de calibração não diz o modelo de impressora e os nomes dos parâmetros podem variar consoante o slicer.
