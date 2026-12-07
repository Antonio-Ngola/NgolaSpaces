# NgolaSpaces

## Estado actual do projecto — 07-12-2026

- O painel de utilizador mostra contagens de gostos, favoritos, jogos comentados e carrinho. Os cartões de gostos, favoritos e comentários abrem listas; cada jogo abre na biblioteca quando adquirido ou na loja quando ainda não pertence à biblioteca.
- As páginas com selector de visualização começam em blocos. O utilizador pode mudar para lista durante a sessão.
- Os códigos de reativação são sempre simulados nos canais disponíveis. O log do processo da API mostra canal, destino mascarado e código; SMS e WhatsApp exigem telefone confirmado. O pop-up de inserção do código abre imediatamente e apresenta erros de envio dentro do próprio diálogo.
- Esta atualização não adiciona nem remove dependências. Os `package.json` e `package-lock.json` permanecem sem alterações; a implementação usa os pacotes já instalados.
- Validação mais recente: `npm run build` no frontend e `node --check app.js` passaram.

NgolaSpaces é uma plataforma de jogos com frontend React/TypeScript, API REST em Express e PostgreSQL. O catálogo e as aquisições são lidos da base de dados; não existe uma lista paralela de jogos no frontend.

## Funcionalidades

- Catálogo pesquisável, detalhes dos jogos, capas e requisitos mínimos/recomendados;
- Detalhes com tamanho, visualizações, guia de instalação, capturas, vídeo, recomendações relacionadas, comentários, reacções e favoritos;
- Carrinho e checkout de demonstração com Multicaixa Express, Referência Multicaixa/ATM, Unitel Money, Afrimoney, PayPay AO, Visa, Mastercard, PayPal e transferência bancária;
- Preços em AOA, USD ou EUR; as taxas USD/EUR são definidas manualmente pela administração;
- Registo, login e sessões persistidas no PostgreSQL;
- Registo sem exigir nome completo; o nome de apresentação inicial usa o nome de utilizador;
- Login com Google, Facebook e Discord através das APIs OAuth; os provedores requerem credenciais locais;
- Atalhos clicáveis para Discord, WhatsApp e Telegram no rodapé; sem convites configurados, abrem a página 404 interna;
- Perfil com carregamento de avatar, edição dos dados pessoais, telefone verificado e alteração de senha;
- Desactivação temporária da conta por 30 dias, reactivação com código e eliminação permanente dos dados após o prazo;
- Animação opcional na escolha de plataforma, com preferência guardada no perfil e respeito à preferência de movimento reduzido do sistema;
- Biblioteca com aquisição por plataforma, remoção pelo utilizador e gestão administrativa das aquisições;
- Painel administrativo protegido para gerir jogos, capas, equipa e contas de utilizadores;
- Pesquisa e modos de visualização em grelha/lista no catálogo, na biblioteca, na página inicial e na administração;
- Dashboard com metricas pessoais de gostos, favoritos, jogos comentados e carrinho; as listas encaminham jogos adquiridos para a biblioteca e os restantes para a loja;
- Gestão administrativa de utilizadores: criar, consultar, editar permissões/senha e apagar;
- Controlo para mostrar/ocultar senhas nos formulários de autenticação e administração;
- Consulta administrativa do histórico de aquisições;
- Redireccionamentos de páginas HTML antigas para as rotas React actuais.

O checkout é estritamente simulado: não liga a bancos ou gateways, não pede dados de cartão e regista uma encomenda fictícia, adicionando os jogos à biblioteca. Os botões de download continuam ilustrativos e não iniciam transferências. Não são fornecidos links de torrents, mirrors ou cópias não autorizadas; a distribuição futura deve usar fontes oficiais ou conteúdo que a plataforma tenha autorização para distribuir.

## Requisitos

- Node.js 20 ou superior e npm;
- PostgreSQL 12 ou superior;
- Um navegador moderno.

As dependências JavaScript directas, os comandos de instalação e as versões bloqueadas estão descritos em [DEPENDENCIES.md](./docs/DEPENDENCIES.md). Os ficheiros `package-lock.json` da raiz e de `client` guardam as versões exactas das dependências directas e transitivas.

## Instalação noutra máquina

Clona/copia o projecto e executa o instalador na raiz. Ele instala, numa só execução, as dependências do backend e do frontend exactamente conforme os lockfiles:

```powershell
npm run setup:deps
```

Também podes executar `node scripts/install-dependencies.js`. Em macOS/Linux, usa `sh ./scripts/install-dependencies.sh`.

O instalador requer Node.js 20+ e acesso à internet para descarregar os pacotes. Não instala Node.js nem PostgreSQL; esses programas têm de estar instalados separadamente. Se a instalação falhar, apresenta o erro e termina com código diferente de zero.

Se o PowerShell bloquear `npm` em Windows, permite scripts locais só para o teu utilizador (não requer administrador):

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Cria a configuração local e edita os valores sem partilhar o ficheiro:

```powershell
Copy-Item .env.example .env
```

Preenche a senha do PostgreSQL em `PGPASSWORD`. Se contiver espaços, envolve-a em aspas no `.env`. Nunca publiques `.env`, senhas ou `SESSION_SECRET`.

Se a API mostrar `client password must be a string`, o `.env` está em falta ou não tem uma senha PostgreSQL válida. Copia `.env.example` para `.env`, substitui `change-me` pela senha configurada no PostgreSQL e reinicia `npm run dev`. Não envies essa senha no chat.

### Login social e comunidades

Os botões de login social estão sempre activos. Cria uma aplicação OAuth em cada provedor e regista estes endereços de callback; sem credenciais, o servidor devolve uma mensagem de configuração em vez de iniciar a autenticação:

| Provedor | Callback local |
| --- | --- |
| Google | `http://127.0.0.1:5173/api/auth/google/callback` |
| Facebook | `http://127.0.0.1:5173/api/auth/facebook/callback` |
| Discord | `http://127.0.0.1:5173/api/auth/discord/callback` |

Preenche `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET` e `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET` localmente. Em produção, define `APP_URL` para a origem HTTPS pública e regista, nessa origem, os callbacks `/api/auth/google/callback`, `/api/auth/facebook/callback` e `/api/auth/discord/callback`. Nunca publiques os segredos.

O primeiro login social cria uma conta quando o provedor devolve um email válido. Se esse email já existir, a aplicação não associa contas automaticamente: entra primeiro pela conta existente. Google e Discord também precisam de confirmar o email. As contas sociais não recebem senha local.

### Dados do perfil e reativacao da conta

No painel pessoal, cada utilizador pode editar o nome, nome de utilizador, e-mail, telefone e senha. Alteracoes exigem a senha atual em contas com senha local; contas exclusivamente OAuth podem definir uma senha local. Os numeros de telefone usam E.164, por exemplo `+244923000000`.

Uma conta pode ser desativada durante 30 dias. Durante esse prazo, o utilizador inicia sessao com a conta desativada e pode pedir um codigo por e-mail, SMS ou WhatsApp. A reativacao e sempre simulada: nenhum fornecedor externo recebe o pedido, mesmo que haja credenciais configuradas. O log do processo da API mostra o canal, destino mascarado e codigo de seis digitos. SMS e WhatsApp ficam disponiveis quando o telefone esta confirmado. Os pedidos mantem um intervalo de 60 segundos e um limite de cinco por dia.

O perfil desativado continua visivel em modo de leitura; apenas o cartao Estado da conta permite escolher o canal e concluir a reativacao. O pop-up do codigo abre ao pedir o envio e mostra eventuais erros dentro do dialogo. Passados 30 dias, o servidor elimina a conta e os dados associados; essa eliminacao e irreversivel.

O rodape liga Discord, WhatsApp e Telegram a paginas internas 404 enquanto nao houver convites. Quando os links forem definidos, substitui os caminhos de comunidade em `communityChannels` em `client/src/components/Layout.tsx` por links de convite seguros.

## Base de dados

Cria a base de dados uma vez, caso ainda não exista, e executa [ngolaspaces.sql](./ngolaspaces.sql) nela através do pgAdmin ou `psql`:

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "CREATE DATABASE ngolaspaces;"
psql -h 127.0.0.1 -p 5432 -U postgres -d ngolaspaces -f .\ngolaspaces.sql
```

O script é aditivo e pode ser reaplicado: cria/actualiza as tabelas de utilizadores, OAuth, códigos de verificação, jogos, aquisições, equipa, capturas, comentários, reacções, favoritos, carrinho, encomendas e taxas de câmbio. Insere os jogos/membros iniciais sem duplicar os existentes e não apaga os dados. Compras legadas são importadas quando o utilizador e o jogo correspondente existem. As aquisições são únicas por utilizador, jogo e plataforma. `games` guarda requisitos, tamanho, guia, vídeo e contador de visualizações. `currency_rates` é criada com AOA como moeda base; USD e EUR ficam sem taxa até serem configuradas manualmente pelo administrador. O servidor aplica automaticamente, no arranque, as migrações aditivas do ciclo de vida da conta; para outras alterações de esquema, reaplica este script.

O utilizador PostgreSQL da aplicação precisa de permissões para criar a tabela de sessões. A aplicação usa `user_sessions` no mesmo banco.

## Executar em desenvolvimento

Depois de instalar dependências e configurar PostgreSQL, basta executar um comando na raiz:

```powershell
npm run dev
```

O comando inicia a API Express e o Vite em conjunto. Para parar ambos, pressiona `Ctrl+C`.

Por omissão, a API usa a porta 3000. Se estiver ocupada, o arranque escolhe a próxima porta livre e actualiza o proxy do Vite automaticamente. Abre o endereço `Local` indicado pelo Vite (normalmente <http://127.0.0.1:5173>); os caminhos `/api`, `/frontend` e `/uploads` serão encaminhados para a API correcta.

Se precisares de iniciar os serviços separadamente para diagnóstico, usa `npm run dev:api` e `npm run dev:client` em terminais diferentes.

Para validar e executar o build de produção:

```powershell
npm run typecheck
npm run build
npm start
```

O Express serve os ficheiros gerados em `client/dist` na porta definida por `PORT` (3000 por omissão).

## Criar o primeiro administrador

Regista uma conta pela aplicação e promove-a usando o e-mail dessa conta:

```powershell
npm run admin:promote -- admin@exemplo.com
```

O comando altera somente a função da conta existente; o registo público nunca aceita uma função administrativa. Inicia sessão novamente para actualizar a função no navegador. A rota `/admin` e todos os endpoints de administração verificam a função actual na base de dados.

## Painel, utilizadores e capas

Em `/admin`, administradores podem criar, editar, activar/desactivar e apagar jogos. O formulário inclui requisitos mínimos/recomendados, tamanho, guia de instalação, URL HTTPS de YouTube/Vimeo, capa e capturas de ecrã JPG/PNG/WEBP (até 8 MB por imagem, 10 por carregamento). As capturas podem ser removidas no mesmo formulário. Também existe a secção **Moedas e pagamentos** para definir quantos Kz correspondem a 1 USD ou 1 EUR; AOA permanece a moeda base. As taxas não são consultadas em tempo real. Jogos com aquisições não podem ser apagados: desactiva-os para os retirar da loja sem perder o histórico.

Na secção **Equipa**, administradores podem adicionar, editar e remover os membros apresentados em `/team`. Cada membro tem nome, cargo e fotografia opcional. A fotografia pode ser carregada em JPG, PNG ou WEBP até 5 MB, substituída ou removida; também se aceitam caminhos `/frontend/IMG/` e URLs HTTPS. A ordem de apresentação é mantida automaticamente. As imagens carregadas ficam em `uploads/team`.

Na secção **Utilizadores**, só administradores podem criar contas, editar nome, utilizador, e-mail, função e senha, ou apagar uma conta. A senha é obrigatória na criação e opcional na edição (em branco mantém a actual). Apagar uma conta elimina permanentemente compras, encomendas, comentários, favoritos, carrinho, associações OAuth, sessões, avatar e registos legados ligados ao e-mail. A conta do administrador actualmente autenticado não pode ser apagada nem perder a função de administrador. O servidor também bloqueia a remoção, desactivação ou despromoção do último administrador activo, incluindo pedidos concorrentes.

No catálogo, o utilizador escolhe a plataforma e adiciona o jogo ao carrinho. O checkout de demonstração regista uma encomenda e adiciona os jogos à biblioteca; não efectua cobranças. Não é permitida a compra duplicada de uma plataforma já adquirida, incluindo quando o carrinho foi criado antes da aquisição. Comentários, reacções e favoritos requerem sessão; a lista de comentários pode ser consultada publicamente. A biblioteca mostra inicialmente a capa e o título; nos detalhes aparecem as plataformas adquiridas e as opções ilustrativas de download. Clicar numa opção de download pede a plataforma antes de confirmar; não inicia transferências. O utilizador pode remover uma aquisição específica da sua biblioteca; o administrador também pode remover aquisições na secção **Aquisições**.

O projecto não inclui capas oficiais de terceiros. Cada jogo sem imagem apresenta uma arte abstracta gerada pela interface; carrega apenas imagens próprias ou com autorização de utilização — não descarregues capas protegidas a partir de resultados de pesquisa do Google. As imagens carregadas ficam em `uploads/games`, os avatares em `uploads/avatars` e as fotografias da equipa em `uploads/team`. Em alojamento, configura armazenamento persistente para `uploads/` ou um serviço de object storage.

## Configuração para alojamento

Define as variáveis no painel do serviço, não no código-fonte:

| Variável | Descrição |
| --- | --- |
| `NODE_ENV` | Define `production` para o ambiente publicado. |
| `PORT` | Porta HTTP fornecida pelo alojamento. |
| `DATABASE_URL` | URL PostgreSQL; alternativa a `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e `PGPASSWORD`. |
| `PGSSL` | Define `true` quando o PostgreSQL exige TLS com certificado verificável. |
| `SESSION_SECRET` | Valor aleatório longo e privado; obrigatório em produção. |
| `APP_URL` | Origem pública da aplicação, usada para callbacks OAuth. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Credenciais OAuth do Google. |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | Credenciais OAuth da Meta/Facebook. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Credenciais OAuth do Discord. |
| `FACEBOOK_GRAPH_VERSION` | Versão da Graph API do Facebook; por omissão `v27.0`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURE` | Envio de códigos por e-mail. `SMTP_HOST` e `SMTP_FROM` activam o canal. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Envio de códigos SMS pela Twilio. |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_TEMPLATE_NAME` | Envio de códigos pela WhatsApp Cloud API; o template tem de estar aprovado e aceitar o código. |
| `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_GRAPH_VERSION` | Idioma do template e versão Graph API; idioma predefinido `en_US`, versão `v27.0`. |

Usa PostgreSQL persistente, backups regulares e armazenamento persistente para as imagens. Em produção, a sessão usa cookie `HttpOnly`, `SameSite=Lax` e `Secure`; as sessões são guardadas na tabela `user_sessions`.

## API principal

| Método e rota | Acesso | Descrição |
| --- | --- | --- |
| `GET /api/games`, `GET /api/games/:slug` | Público | Catálogo e detalhes. |
| `GET /api/games/:slug/comments`, `POST /api/games/:slug/views` | Público | Comentários e registo de visualizações. |
| `GET /api/currency-rates` | Público | Moedas com as taxas configuradas. |
| `GET /api/team` | Público | Membros apresentados na página da equipa. |
| `POST /api/auth/register`, `POST /api/auth/login` | Público | Registo e autenticação por senha. |
| `GET /api/auth/providers`, `GET /api/auth/:provider` | Público | Estado dos provedores e início de login OAuth. |
| `GET /api/auth/:provider/callback` | Provedor OAuth | Callback de Google, Facebook ou Discord. |
| `POST /api/auth/logout`, `GET /api/auth/me` | Sessão | Terminar sessão e obter a conta actual. |
| `GET /api/dashboard`, `GET /api/library` | Sessão | Perfil e biblioteca. |
| `PUT /api/profile` | Sessão | Editar dados pessoais e senha. |
| `GET /api/profile/phone-code-options`, `POST /api/profile/phone-code`, `POST /api/profile/verify-phone` | Sessão | Configurar e confirmar o telefone por SMS/WhatsApp. |
| `POST /api/profile/deactivate`, `DELETE /api/profile` | Sessão | Desactivar por 30 dias ou eliminar permanentemente a conta própria. |
| `/api/account/reactivation-options`, `/api/account/reactivation-code`, `/api/account/reactivate` | Sessão de reactivação limitada | Consultar canais, enviar e validar um código de reactivação. |
| `POST /api/purchases` | Sessão | Aquisição de jogo gratuito. |
| `/api/games/:slug/comments`, `/api/games/:slug/like`, `/api/comments/:id/like`, `/api/games/:slug/favorite` | Sessão para escrita | Comentários, reacções e favoritos. |
| `/api/cart`, `/api/cart/checkout`, `/api/favorites` | Sessão | Carrinho, checkout simulado e favoritos. |
| `DELETE /api/library/:gameId` | Sessão | Remover um jogo da própria biblioteca. |
| `POST /api/profile/avatar` | Sessão | Carregamento de avatar. |
| `PUT /api/profile/preferences` | Sessão | Guardar preferência de animação da selecção de plataforma. |
| `/api/admin/games` | Administrador | CRUD de jogos e upload de capas. |
| `/api/admin/games/:id/screenshots` | Administrador | Carregar e remover capturas. |
| `/api/admin/currency-rates` | Administrador | Consultar e editar taxas manuais. |
| `/api/admin/team` | Administrador | CRUD dos membros da equipa e das respectivas imagens. |
| `/api/admin/users` | Administrador | CRUD de contas; apagar elimina os dados associados. |
| `/api/admin/purchases` | Administrador | Consultar aquisições e remover jogos de bibliotecas. |

## Estrutura

- `app.js` — API Express, autenticação, sessões, uploads e servidor estático;
- `scripts/dev.js` — arranque conjunto da API e Vite com detecção de porta livre;
- `scripts/promote-admin.js` — promoção local de uma conta existente;
- `ngolaspaces.sql` — esquema PostgreSQL e seed inicial;
- `client/src/pages` — páginas React;
- `client/src/components` — componentes e layout partilhados;
- `client/src/services/api.ts` — chamadas do frontend à API;
- `.env.example` — modelo de configuração local, sem credenciais reais;
- `docs/DEPENDENCIES.md` — inventário e instalação das dependências.

## Ignorar ficheiros locais

O [.gitignore](./.gitignore) exclui dependências instaladas, builds, uploads e configurações `.env` com segredos, preservando `.env.example`. Mantém ambos os `package-lock.json` versionados para que `npm ci` reproduza a instalação.
