# Portfólio de Carreira

Um lugar só seu para guardar o que você fez no trabalho: o que entregou, os feedbacks que recebeu, os cursos, as avaliações e o seu plano de crescimento. Assim, na hora de um 1:1 (a conversa individual com quem lidera você) ou de uma avaliação, você não depende da memória. Tudo fica guardado no seu computador, sem cadastro e sem senha.

https://github.com/user-attachments/assets/23362242-639c-4cc8-b688-8d5577b99f6e

**Nesta página:** [O que dá para fazer](#o-que-dá-para-fazer) · [Instalar no Windows](#instalar-no-windows) · [Primeiros 5 minutos](#primeiros-5-minutos) · [Dia a dia](#dia-a-dia) · [Seus dados e cópias de segurança](#seus-dados-e-cópias-de-segurança) · [Conectar ao Claude Code](#conectar-ao-claude-code) · [Se algo der errado](#se-algo-der-errado) · [Para quem desenvolve](#para-quem-desenvolve)

## O que dá para fazer

- **Chegar no 1:1 com a pauta pronta.** A tela **Preparar 1:1** junta o que aconteceu no período (Entregas, Feedbacks, Cursos concluídos e Ações feitas) e copia tudo como texto.
- **Lembrar o que você entregou.** Em **Entregas**, você anota o que fez, o resultado, os números, os desafios e as ferramentas que usou.
- **Guardar o que disseram do seu trabalho.** Em **Feedbacks**, você registra Elogios e Pontos de melhoria, de quem vieram e em que momento.
- **Ter os certificados à mão.** Em **Cursos**, você marca o que está em andamento ou concluído e anexa o certificado.
- **Saber em que você está evoluindo.** Em **Competências**, você dá uma nota de 1 a 5 para o nível atual e o desejado, e vê quais registros comprovam cada uma.
- **Guardar as avaliações da empresa.** Em **Avaliações**, ficam a nota, os pontos fortes, os pontos a melhorar e o documento.
- **Planejar os próximos passos.** No **PDI** (Plano de Desenvolvimento Individual), você escreve Objetivos de curto, médio e longo prazo, cada um com as suas Ações e prazos.
- **Ver o ano de uma vez.** O **Painel** mostra os totais, o ano mês a mês, os Feedbacks recentes e o que falta fazer.
- **Apagar sem medo.** O que você apaga vai para a **Lixeira** e pode voltar por 30 dias.
- **Ter cópias de segurança.** O sistema faz uma cópia toda vez que liga, e você pode fazer outra quando quiser.
- **Pedir ajuda ao Claude.** Se você usa o Claude Code, uma inteligência artificial, ele pode ler e escrever os seus registros. É opcional.
- **Escolher as cores.** No botão de tema, ao lado de **Novo registro**: Automático, Claro ou Escuro.

Os anexos podem ser PDF, PNG, JPEG ou WebP, de até 20 MB cada.

## Instalar no Windows

Você só faz isto uma vez. Precisa de internet para instalar; depois, o sistema funciona sem ela.

1. **Instale o Docker Desktop.** É um programa gratuito para uso pessoal que roda o sistema numa caixa separada, sem você precisar instalar mais nada. Baixe em [docker.com](https://www.docker.com/products/docker-desktop/), abra o arquivo baixado e siga as telas. Se ele pedir para reiniciar o computador, reinicie.

   *O que você deve ver:* o **Docker Desktop** no menu Iniciar.

2. **Abra o Docker Desktop** e espere ele terminar de ligar.

   *O que você deve ver:* a janela do Docker avisando que está rodando ("Engine running"). Deixe-o aberto.

3. **Baixe o projeto.** Abra [a página do projeto](https://github.com/LuizFelipexDD/portfolio-carreira), clique no botão verde **Code** e depois em **Download ZIP**.

   *O que você deve ver:* o arquivo `portfolio-carreira-main.zip` na pasta Downloads.

4. **Extraia o arquivo numa pasta fixa.** Clique nele com o botão direito, escolha **Extrair Tudo** e indique um lugar que você não vá apagar, como `Documentos`. As suas cópias de segurança vão ficar dentro dessa pasta.

   *O que você deve ver:* uma pasta `portfolio-carreira-main`. Pode haver outra com o mesmo nome dentro dela. A certa é a que mostra o arquivo `compose.yaml`.

5. **Abra o terminal nessa pasta.** O terminal é uma janela onde você cola comandos em vez de clicar em botões. Com a pasta aberta, clique na barra de endereço, no alto da janela, escreva `powershell` e aperte Enter.

   *O que você deve ver:* uma janela com texto, e o nome da pasta na última linha.

6. **Cole este comando e aperte Enter:**

   ```sh
   docker compose up -d --build
   ```

   *O que você deve ver:* várias linhas passando. Na primeira vez pode demorar alguns minutos, porque ele baixa o que precisa. Acabou quando aparecer `portfolio-carreira` com `Started` e você puder escrever de novo.

7. **Abra [http://localhost:3210](http://localhost:3210) no navegador.** Esse endereço só existe no seu computador. Vale salvar nos favoritos.

   *O que você deve ver:* o **Painel**, ainda vazio, com o botão **Novo registro** no alto.

## Primeiros 5 minutos

**1. Registre a sua primeira Entrega**

1. Clique em **Novo registro**. A opção **Entrega** já vem marcada.
2. Em **O que você entregou?**, escreva uma frase. Por exemplo: "Organizei o treinamento da equipe".
3. A data de hoje já vem preenchida em **Quando?**. Mude se precisar.
4. Se quiser, conte o **Resultado** e o **Número ou métrica**. Em **Quer contar mais?** há outros campos, todos opcionais.
5. Clique em **Salvar Entrega**. Um aviso confirma que ela foi salva.

**2. Crie um Objetivo com uma Ação**

1. No menu, clique em **PDI**.
2. Escolha um prazo (Curto, Médio ou Longo) e clique em **+ Novo Objetivo**.
3. Escreva aonde você quer chegar e clique em **Adicionar Objetivo**.
4. Nesse Objetivo, clique em **+ Ação neste Objetivo**.
5. Escreva um passo concreto, escolha o **Prazo** e clique em **Adicionar Ação**. Quando terminar esse passo, clique na Ação para abri-la e marque **Feita**.

**3. Prepare o seu próximo 1:1**

1. No menu, clique em **Preparar 1:1**.
2. Escolha o período, como **Últimos 3 meses**. A Entrega que você acabou de registrar aparece ali.
3. Clique em **Copiar como texto** e cole onde quiser com Ctrl+V: num e-mail, num documento ou numa mensagem.

Para mudar ou apagar algo, use o menu de três pontinhos do item: **Editar** ou **Excluir**. No PDI, clique na Ação para abri-la, e os três pontinhos aparecem.

## Dia a dia

Os comandos abaixo são colados no terminal, aberto na pasta do projeto (passo 5 da [instalação](#instalar-no-windows)).

**Ligar.** Abra o Docker Desktop e depois http://localhost:3210. O sistema liga junto com o Docker, a não ser que você o tenha parado. Nesse caso, use:

```sh
docker compose up -d
```

**Parar.** Os seus registros continuam guardados.

```sh
docker compose stop
```

**Atualizar para uma versão nova:**

1. Faça uma [cópia de segurança](#fazer-uma-cópia-agora).
2. Baixe o ZIP de novo, como no passo 3 da instalação.
3. Extraia e copie os arquivos novos **para dentro da mesma pasta de antes**, aceitando substituir os antigos. Não comece uma pasta nova e **não apague a pasta `backups`**: é lá que estão as suas cópias.
4. No terminal, rode:

   ```sh
   docker compose up -d --build
   ```

Se a versão nova precisar mudar a forma de guardar os dados, o sistema faz uma cópia de segurança sozinho antes.

## Seus dados e cópias de segurança

**Onde ficam os registros:** dentro do Docker, num espaço chamado `portfolio-data` (o Docker chama isso de "volume"). Só o seu computador consegue abrir o sistema.

**Onde ficam as cópias:** na pasta `backups`, dentro da pasta do projeto. Cada cópia é uma pasta com a data e a hora no nome, como `2026-12-01_100000`, e leva os registros e os anexos. O sistema guarda as 30 mais recentes e apaga as mais antigas.

> **O que NÃO fazer**
>
> - **Não apague o volume `portfolio-data`** nem use as opções do Docker de limpar ou apagar dados ("Clean / Purge data", "Reset to factory defaults"). Isso apaga os seus registros.
> - **Não apague a pasta do projeto.** As cópias de segurança estão dentro dela.
>
> Para ter mais proteção, copie a pasta `backups` de vez em quando para um pen drive ou outro lugar seguro.

### Fazer uma cópia agora

Com o sistema ligado, cole no terminal:

```sh
docker exec portfolio-carreira node src/cli/backup.ts
```

O comando mostra o nome da pasta criada dentro de `backups`.

### Restaurar uma cópia

Restaurar troca os registros atuais pelos da cópia.

1. Abra a pasta `backups` e escolha a cópia pela data e hora do nome.
2. Pare o sistema:

   ```sh
   docker compose stop
   ```

3. Restaure, trocando `2026-12-01_100000` pelo nome da sua cópia:

   ```sh
   docker compose run --rm app node src/cli/restore.ts /backups/2026-12-01_100000
   ```

4. Leia a mensagem. Deu certo se ela começar com "Cópia restaurada". Antes de trocar, o sistema guarda o estado atual numa cópia nova e mostra o nome dela. Se algo der errado, nada é trocado e a mensagem diz qual cópia restaurar.
5. Ligue de novo:

   ```sh
   docker compose up -d
   ```

Uma cópia feita numa versão anterior do sistema também serve: ele a atualiza sozinho ao ligar.

## Conectar ao Claude Code

Esta parte é opcional. O Claude Code é um programa de inteligência artificial da Anthropic. Conectado, ele responde perguntas sobre os seus registros e também escreve neles. O que ele lê para responder é enviado à Anthropic, a empresa do Claude.

Com o Claude Code instalado e o sistema ligado, cole isto no terminal uma única vez:

```sh
claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts
```

Depois, abra o Claude Code e peça com as suas palavras. Exemplos:

- "O que preciso fazer esta semana?" (lê as Ações do PDI, com prazo e atrasadas)
- "Quais Feedbacks recebi no trimestre?"
- "Qual foi o resultado das minhas Entregas deste ano?"
- "Registra uma Entrega de hoje: publiquei o painel de vendas"
- "Marca a Ação 'Ler o livro' do PDI como feita"
- "Apaga o Feedback 12" (vai para a Lixeira; "restaura o Feedback 12" traz de volta)

Bom saber:

- **Você fica no controle.** Antes de gravar, a IA diz o que vai gravar; antes de apagar, pede confirmação.
- **Há uma cópia de segurança só para a IA.** O sistema a faz antes de ela gravar, no máximo uma por hora, e guarda as 10 mais recentes na pasta `ia`, dentro de `backups`.
- **Anexos, só pela tela.** A IA vê apenas o nome e o tipo deles.
- **Listas longas vêm cortadas** nos 100 registros mais recentes. A IA avisa e pode filtrar por ano.

## Se algo der errado

**O terminal mostra um erro falando de "docker daemon" ou "docker engine".** O Docker Desktop está fechado ou ainda ligando. Abra-o, espere aparecer que está rodando e cole o comando de novo.

**O terminal diz "no configuration file provided".** Ele foi aberto na pasta errada. Abra-o na pasta que tem o arquivo `compose.yaml`.

**A página não abre.**

1. Confira se o Docker Desktop está aberto.
2. No terminal, na pasta do projeto, rode `docker compose up -d`, espere uns 10 segundos e recarregue a página.
3. Confira o endereço: é `http://localhost:3210`, com `http` e não `https`.
4. Se ainda não abrir, rode `docker compose logs app`. As últimas linhas mostram o motivo.

**O erro diz que a porta 3210 já está em uso ("port is already allocated").** A porta é o número no fim do endereço, e outro programa está usando o mesmo. Troque o número:

1. No terminal, na pasta do projeto, rode `notepad .env` e aceite criar o arquivo. Se ele já existir, só mude a linha do próximo passo.
2. Escreva `APP_PORT=3211`, salve e feche.
3. Rode `docker compose up -d` e abra http://localhost:3211. O endereço passa a ser esse.

**Apaguei algo sem querer.** No menu, abra **Lixeira** e clique em **Restaurar** no item. Você tem 30 dias.

**Mudei um texto e quero o antigo de volta.** A Lixeira só guarda o que foi apagado. Para voltar um texto, [restaure uma cópia](#restaurar-uma-cópia) de antes da mudança. O que você registrou depois dessa cópia sai da tela, mas fica guardado na cópia nova que o sistema faz ao restaurar.

## Para quem desenvolve

Daqui para baixo é a parte técnica. Para usar o sistema, você não precisa dela.

### Configurar

Copie `.env.example` para `.env` e ajuste a porta (`APP_PORT`), o fuso (`TZ`) ou a pasta das cópias (`BACKUP_HOST_DIR`). Não há segredos.

- Os dados ficam no volume do Docker `portfolio-data`, fora do código. O sistema só aceita conexões do próprio computador (127.0.0.1).
- Cada cópia é uma pasta `AAAA-MM-DD_HHMMSS` (hora do fuso de `TZ`) com `portfolio.db`, os anexos e `manifest.json`. Outras pastas e arquivos que você puser em `backups/` não são tocados.
- A IA usa um servidor MCP (o protocolo que deixa a IA usar ferramentas) que roda dentro do mesmo container. Ferramentas: `list_items` (lê Entregas, Feedbacks, Cursos, Competências, Avaliações e o PDI; o que está na Lixeira não aparece), `create_item`, `update_item`, `delete_item` e `restore_item`.

### Desenvolver

Precisa do Node 24. Os testes de tela usam o Microsoft Edge.

```sh
npm install        # instala as dependências e liga o gancho de pre-commit (roda npm run check)
npm run seed       # grava Entregas de exemplo em ./.data-dev
APP_PORT=3398 npm run dev   # compila a tela e sobe em http://localhost:3398 (dados em ./.data-dev)
npm run backup     # cópia de ./.data-dev em ./.data-dev/backups
```

No PowerShell, defina a porta antes: `$env:APP_PORT='3398'; npm run dev`.

- Use sempre `APP_PORT` numa porta livre. Sem ela, o app usa a 3210, a mesma do sistema em Docker.
- Em desenvolvimento, as cópias vão para `./.data-dev/backups`, nunca para `./backups`, que guarda as cópias reais do Docker. Para outra pasta, defina `BACKUP_DIR`.
- Mudou o código? Pare com Ctrl+C e rode `npm run dev` de novo.

### Testar

```sh
npm run check                          # formato, lint, tipos e testes de unidade (Biome, tsc, Vitest)
npx playwright test                    # todos os testes de tela, no Edge
npx playwright test 803                # só os arquivos de tests/e2e com 803 no nome
```

Os testes de tela sobem o app sozinhos, na porta de `E2E_PORT` (padrão 3299), com dados e cópias numa pasta temporária em `.tmp/`. Nada toca nos dados reais.

### Estrutura das pastas

```
src/
  core/      regras, banco SQLite, migrações, Lixeira, anexos e cópias (único que toca nos dados)
  server/    servidor HTTP (Fastify) e a API usada pela tela
  mcp/       servidor MCP: as ferramentas da IA
  cli/       comandos de cópia, restauração e dados de exemplo
  web/       a tela (React + Vite)
  testing/   bancos de versões antigas para testar atualizações
tests/e2e/   testes de tela (Playwright)
scripts/     ensaio de atualização no Docker
docs/design/tokens.css   cores, fontes e medidas da tela
Dockerfile · compose.yaml · .env.example
```

## Licença

Todos os direitos reservados. Nenhuma permissão de uso, cópia ou distribuição é concedida sem autorização.
