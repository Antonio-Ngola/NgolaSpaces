# Dependências do NgolaSpaces

## Estado da lista — 07-12-2026

A atualização mais recente adicionou os indicadores e listas de atividade do utilizador e tornou os códigos de reativação simulados. Não foram adicionadas nem removidas dependências: as alterações usam React, React Router, lucide-react, Express e pg, já declarados nos manifestos. Os `package.json` e `package-lock.json` não precisaram de alterações.

Este inventário lista os requisitos para instalar e executar o projecto noutra máquina. As versões exactas (incluindo dependências transitivas) estão nos dois ficheiros `package-lock.json`; não os apagues nem os edites manualmente.

## Ferramentas e serviços

| Ferramenta | Requisito |
| --- | --- |
| Node.js | 20 ou superior |
| npm | Versão incluída com Node.js; `npm ci` requer os lockfiles npm v3 do projecto |
| PostgreSQL | 12 ou superior; instância local ou alojada |
| Navegador | Chrome, Firefox, Edge ou Safari actualizado |

Não é necessária instalação global de bibliotecas JavaScript nem de ferramentas de build.

## Backend — raiz do projecto

Declaradas em `package.json`:

| Pacote | Versão declarada | Utilização |
| --- | --- | --- |
| `bcryptjs` | `^3.0.2` | Hash/verificação de senhas. |
| `connect-pg-simple` | `^10.0.0` | Persistência das sessões Express no PostgreSQL. |
| `dotenv` | `^16.6.1` | Leitura da configuração local `.env`. |
| `express` | `^5.1.0` | API HTTP e servidor do frontend construído. |
| `express-session` | `^1.18.2` | Sessões e cookies de autenticação. |
| `multer` | `^2.0.0` | Upload de avatares e capas. |
| `nodemailer` | `^10.6.4` | Envio SMTP dos códigos de confirmação e reactivação. |
| `pg` | `^8.16.3` | Cliente e pool PostgreSQL. |

## Frontend — `client`

Declaradas em `client/package.json`:

| Pacote | Versão declarada | Classificação/uso |
| --- | --- | --- |
| `lucide-react` | `^0.468.0` | Ícones. |
| `react` | `^19.0.0` | Interface React. |
| `react-dom` | `^19.0.0` | Renderização no navegador. |
| `react-icons` | `^5.7.0` | Ícones de marcas para login social e comunidade. |
| `react-router-dom` | `^7.0.0` | Rotas do frontend. |
| `@types/react` | `^19.0.0` | Tipos React para TypeScript (desenvolvimento). |
| `@types/react-dom` | `^19.0.0` | Tipos React DOM para TypeScript (desenvolvimento). |
| `@vitejs/plugin-react` | `^4.3.4` | Integração React do Vite (desenvolvimento/build). |
| `typescript` | `^5.7.2` | Verificação e compilação de tipos (desenvolvimento). |
| `vite` | `^6.0.5` | Servidor de desenvolvimento e build (desenvolvimento). |

## Instalação reproduzível

Executa o instalador a partir de qualquer terminal na pasta do projecto:

```powershell
npm run setup:deps
```

O mesmo instalador pode ser iniciado directamente por Node ou através de npm:

```powershell
node scripts/install-dependencies.js
```

Em macOS/Linux, executa `sh ./scripts/install-dependencies.sh`. O script valida Node.js 20+, confirma a presença dos dois lockfiles e executa `npm ci` no backend e no frontend. Se uma etapa falhar, interrompe a instalação e devolve erro. Node.js, npm e PostgreSQL são requisitos do sistema e não são descarregados pelo instalador.

## Actualizar após adicionar/remover pacotes

- Dependência do backend: `npm install <pacote>` na raiz;
- Dependência de desenvolvimento do backend: `npm install --save-dev <pacote>` na raiz;
- Dependência do frontend: `npm install <pacote> --prefix client`;
- Dependência de desenvolvimento do frontend: `npm install --save-dev <pacote> --prefix client`.

Estes comandos actualizam o `package.json` apropriado e o respectivo `package-lock.json`. Actualiza também esta lista e valida com:

```powershell
npm run typecheck
npm run build
```
