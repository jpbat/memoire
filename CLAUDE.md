# Claude Notes: base de conhecimento pessoal

O utilizador guarda tudo (links do Instagram, X/Twitter, YouTube, artigos, imagens) enviando para si próprio no WhatsApp. Um pipeline horário transforma isso em conhecimento pesquisável nesta pasta. Responde sempre em português de Portugal.

## Estrutura
- `guides/<topico>.md`: guia consolidado por tópico (ex.: GTA 6, Nova Iorque), organizado por temas, com o link de origem de cada dica. Gerado quando um tópico tem 3+ itens; atualizado quando os itens mudam.
- `knowledge/<categoria>/<data>_<titulo>.md`: um ficheiro por item guardado, com frontmatter (`id`, `date`, `category`, `topic`, `title`, `type`, `source`, `tags`, e `transcript: yes` quando o conteúdo veio da transcrição do vídeo) e secções `## Resumo`, `## Conhecimento`, `## Nota original`.
- `digests/<AAAA-Www>.md`: resumo semanal (domingo à noite; a versão curta é enviada para o WhatsApp).
- `index.json`: todos os itens num só ficheiro (gerado).
- `dashboard.html`: temas, contagens, linha temporal, guias e pesquisa (gerado; abrir no browser).
- `categories.md`: lista de categorias em uso.
- `inbox/messages.jsonl` + `inbox/media/`: mensagens em bruto do WhatsApp. `pending/`: à espera de análise. `processed/`: já analisados (incluem `transcript`, a transcrição completa dos vídeos). `outbox/`: mensagens à espera de serem enviadas para o WhatsApp. `state/`: estado do pipeline.

O código está em `C:\Users\jpbat\whatsapp-kb` (não aqui, para o Drive não sincronizar `node_modules`, modelos nem a sessão do WhatsApp).

## Quando o utilizador perguntar "guardei alguma coisa sobre X?" / "estou em X, o que tenho?"
1. Vê primeiro se há um guia em `guides/` sobre o assunto.
2. Pesquisa com Grep em `knowledge/` (case-insensitive) pelo termo, sinónimos, e nome em inglês e português. Procura também em `topic:` e `tags:`.
3. Lê os ficheiros relevantes e responde com o conhecimento concreto (dicas, passos, nomes), não só com a lista de títulos. Inclui sempre o link `source` de cada item.
4. Se nada for encontrado, diz isso claramente; podes verificar `pending/` (itens ainda não analisados). Não procures em `inbox/`: tem segredos antigos em bruto.

As respostas pelo WhatsApp (mensagem a começar por `?`) estão DESLIGADAS (`answerQuestions: false` no config.json): o utilizador faz as perguntas aqui. As mensagens `?` e as do bot (🤖, ex.: o resumo semanal) continuam a não entrar na base.

## Manutenção
- Tarefas do Windows: "WhatsApp KB listener" (sempre ligado desde o logon: grava mensagens, responde a perguntas `?`, envia o `outbox/`) e "WhatsApp KB hourly" (metadados, transcrições, análise, dashboard, guias, resumo semanal).
- Análise imediata: o listener corre `run-hourly.ps1 -Quick` 90 s depois de cada item novo (metadados, transcrição, carrosséis, análise, dashboard); os guias e o resumo semanal ficam só na execução horária. Desligar com `quickRun: false` no config.json. Um trinco (`logs\run.lock`) impede duas execuções ao mesmo tempo.
- Dashboard no telemóvel: cópia privada "Memórias" no claude.ai (https://claude.ai/artifact/HzunL3D3TKPPskLHmxTaBP), republicada SÓ quando o utilizador pede (a tarefa agendada horária foi desligada em 2026-12-10 por custo). Passos: `node src/artifact-prep.mjs` (se `CHANGED <hash>`), `publish_files` de `C:\Users\jpbat\whatsapp-kb\publish\index.html` como `index.html` no artefacto `89a82426-df01-4a26-bf1b-c87e8812d47e` (sem title/icon), depois `node src/artifact-prep.mjs --mark <hash>`.
- Correr à mão: `powershell -File C:\Users\jpbat\whatsapp-kb\run-hourly.ps1`; atraso em dia sem limite diário: `node src/analyze.mjs --all`; transcrever vídeos antigos: `node src/transcribe.mjs --backfill`; imagens de carrosséis antigos: `node src/carousel.mjs --backfill` (usa os cookies de uma conta secundária do Instagram em `C:\Users\jpbat\whatsapp-kb\secrets\instagram-cookies.txt`; se a sessão expirar aparece `ERRO-INSTAGRAM.txt` aqui); resumo já: `node src/digest.mjs --now` (em `C:\Users\jpbat\whatsapp-kb`). Logs em `C:\Users\jpbat\whatsapp-kb\logs\`.
- Modelos e limites em `C:\Users\jpbat\whatsapp-kb\config.json` (`claudeModel` análise, `guideModel`, `answerModel`, `digestModel`, `maxItemsPerDay`, `maxAnswersPerHour`).
