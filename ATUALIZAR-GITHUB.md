# Como atualizar o NgolaSpaces no GitHub

Repositório: https://github.com/Antonio-Ngola/NgolaSpaces
Branch: `main`

---

## Fluxo normal (todas as vezes)

Dentro da pasta do projecto (`C:\Users\ToniNgola\Desktop\VScode\NgolaSpaces`):

```powershell
git status
git add .
git commit -m "descreve o que mudaste"
git push
```

Ou tudo numa linha:

```powershell
git add .; git commit -m "descreve o que mudaste"; git push
```

Troca a mensagem a cada commit. Já não precisas de `-u origin main` nem de `--force`.

---

## Antes de cada commit

Corre `git status` e lê a lista. Confirma que **não** aparecem:

- `.env` ou `client/.env` (só os `.env.example` podem ir)
- `node_modules/`
- chaves, tokens, passwords ou dumps de base de dados com dados reais
- a pasta `uploads/` (ficheiros enviados por utilizadores não vão para o repo)

O `.gitignore` já protege isto, mas a verificação demora dois segundos e um segredo enviado por engano não tem volta.

---

## Mensagens de commit

Escreve o que mudou, não "update" nem "alterações".

| Mau | Bom |
|-----|-----|
| `update` | `adiciona filtro por plataforma na loja` |
| `alterações` | `corrige login com Google` |
| `fix` | `valida tamanho da password no registo` |

O histórico de commits é o que um recrutador vê da tua forma de trabalhar. Commits pequenos e frequentes mostram que o projecto evolui.

---

## Problemas comuns

**`rejected (non-fast-forward)`**
O repo no GitHub tem alterações que não tens localmente. Resolve com:

```powershell
git pull --rebase
git push
```

**`Authentication failed` ou `Invalid username or token`**
Credencial antiga ou inválida. Apaga-a e repete o push:

```powershell
"protocol=https`nhost=github.com`n`n" | git credential reject
git push
```

Autoriza no browser com a conta `Antonio-Ngola`. Se pedir password no terminal, usa um Personal Access Token (github.com/settings/tokens, permissão `repo`).

**`Repository not found`**
O repo não existe com esse nome/utilizador, ou o Git autenticou com outra conta. Abre o URL no browser e confirma. Para corrigir o remoto:

```powershell
git remote -v
git remote set-url origin https://github.com/Antonio-Ngola/NgolaSpaces.git
```

**`Please tell me who you are`**
Falta configurar o nome e email do Git (uma vez só):

```powershell
git config --global user.name "Antonio Ngola"
git config --global user.email "o-teu-email@exemplo.com"
```

**Adicionei um ficheiro por engano (antes do commit)**

```powershell
git restore --staged nome-do-ficheiro
```

**Já commitei um segredo (`.env`, chave, token)**
Apagar o ficheiro num commit novo **não chega**: fica no histórico. Roda a chave/token imediatamente (considera-a comprometida) e só depois limpa o histórico.

---

## Regras

1. **Não uses `--force`** neste repo. Foi só para a reescrita inicial; agora o histórico tem valor.
2. **Nunca faças commit de `.env`.** Só os `.env.example`, com valores falsos.
3. **Faz `git status` antes de cada commit.**
4. **Um commit = uma alteração com sentido.** Evita juntar dez coisas diferentes numa mensagem só.

---

## Comandos úteis

```powershell
git status                  # o que mudou
git diff                    # ver as alterações linha a linha (antes do add)
git log --oneline           # histórico resumido
git pull                    # trazer alterações do GitHub
git remote -v               # ver para onde o push vai
```
