# Atualizar o seu sistema para o Marco 8

Ensaiado pelo Tester em 2026-12-15, do Marco 7 para o Marco 8, sem perder nenhum dado. Antes de mudar o banco, o sistema faz sozinho uma cópia de segurança.

1. Abra o Docker Desktop e feche o Claude. Anote a hora.
2. No terminal: `cd C:\PortifolioCarreira`
3. `git switch main`
4. `docker compose up -d --build` e espere terminar. Não deve aparecer a palavra ERROR.
5. Abra a pasta `backups`. A pasta mais nova tem a hora de agora e, no arquivo `manifest`, `"schemaVersion": 11`.
6. Abra http://localhost:3210 e aperte Ctrl+F5.

O que você deve ver: "Preparar 1:1" no menu, com 5 grupos. Em "Ações feitas", a frase "N Ações feitas sem data ficaram de fora." (são as que você já tinha marcado). "✓ Copiado" ao apertar "Copiar como texto". Uma Ação marcada agora no PDI aparece com "feita em" e a data de hoje.

Se algo der errado: pare e me avise com o que apareceu na tela. Para voltar ao que roda hoje: `git switch --detach de8e662` e `docker compose up -d --build`. Os dados continuam; uma Ação marcada na versão antiga fica sem data.
