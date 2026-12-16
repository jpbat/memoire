---
topic: Claude Code
category: Tecnologia
items: 3
updated: 2026-12-09
---

# Claude Code: o que guardei

Dois reels sobre como gastar menos limite de uso no Claude Code e um sobre uma ferramenta construída em cima dele para procurar emprego.

## Poupar tokens: escolha de modelos (advisor setup)
- Define o Sonnet como modelo principal: no Claude Code, `/model` e escolhe Sonnet. Ele escreve e corre todo o código. ([fonte](https://www.instagram.com/reel/Dgis35ShrZf/))
- Ativa o advisor com Opus: escreve `/advisor` e escolhe Opus (comando conforme o vídeo; confirmar no Claude Code). O Opus só intervém para escrever o plano, corrigir um erro que se repete e rever o trabalho no fim. ([fonte](https://www.instagram.com/reel/Dgis35ShrZf/))
- Define o modelo dos sub-agentes como Haiku nas definições do Claude Code, para a pesquisa de ficheiros e a leitura de páginas web correrem no modelo mais barato. ([fonte](https://www.instagram.com/reel/Dgis35ShrZf/))
- Resultado pretendido: o Opus só corre nas partes que importam, em vez de pagar preço de Opus por tudo. O autor diz que corta o uso em cerca de 50 %. ([fonte](https://www.instagram.com/reel/Dgis35ShrZf/))

## Poupar tokens: ferramentas gratuitas do GitHub
- Problema: a cada sessão nova o Claude Code gasta muitos tokens a reler o mesmo projeto, e os limites esgotam depressa. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))
- Graphify: transforma a pasta do projeto num mapa de como tudo se liga, para o Claude deixar de reler todos os ficheiros. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))
- RTK: limpa o texto que os comandos do terminal devolvem antes de o Claude o ler; segundo o autor, poupa até 90 % nos comandos do dia a dia. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))
- Ponytail: faz o Claude escrever o código mais curto que funciona, sem cortar caminhos. Há uma nota separada sobre esta ferramenta. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))
- Promessa do autor: o consumo pode cair mais de metade e o plano de 20 $ passa a render como o de 100 $. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))

## Projetos construídos sobre o Claude Code: procura de emprego
- AI Job Search (Mads Lorentzen, repo com 51K estrelas) automatiza a procura de emprego. Para usar: fazer fork do repo e correr `/setup`. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- `/scrape`: pesquisa bolsas de emprego e ordena cada vaga pela adequação ao teu perfil. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- `/apply`: adapta o CV e escreve a carta de apresentação; um segundo agente revê as duas versões. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- Verificação ATS: lê o PDF como o software de recrutamento e não inventa experiência. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- `/interview`: pacote de preparação e uma ronda de entrevista simulada. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- Resultado referido na legenda: após um despedimento, 69 candidaturas, 20 entrevistas e um contrato assinado. ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))

## Por verificar
- O link do repositório das três ferramentas (Graphify, RTK, Ponytail) não está guardado: é preciso comentar "CLAUDE" no post. ([fonte](https://www.instagram.com/reel/DgsAiXDBrYU/))
- O guia completo do advisor setup só é enviado a quem comentar "TOKENS"; confirmar o comando `/advisor` no Claude Code. ([fonte](https://www.instagram.com/reel/Dgis35ShrZf/))
- O link do AI Job Search só é enviado por DM a quem comenta "JOBS". ([fonte](https://www.instagram.com/reel/DepbjidJHrj/))
- As percentagens de poupança (50 %, 90 %, "mais de metade") são afirmações dos autores, não medidas.
