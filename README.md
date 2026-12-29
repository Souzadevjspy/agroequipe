# AgroEquipe · GroupAgros

Controle de presença, folgas, faltas e trocas (escala 5x2) da equipe da fazenda.
Só a administração usa; funcionários não têm acesso.

## Uso diário
1. **Equipe**: cadastre cada funcionário e marque os dois dias de folga.
2. **Lançamentos**: toque em *Marcar previstos presentes*, ajuste as exceções e *Confirmar*.
3. **Calendário**: programe, mova ou repita folgas.
4. **Relatórios**: no fim do mês, gere PDF, Excel ou CSV e compartilhe com a contabilidade.

Quem trabalha na folga gera uma **folga pendente** até descansar ou a pendência ser encerrada.
O sistema não calcula descontos nem pagamentos.

## Dois modos
| | Sem Supabase (modo local) | Com Supabase |
|---|---|---|
| Onde ficam os dados | só no aparelho | aparelho + nuvem |
| Login | não | e-mail e senha |
| Funciona sem internet | sim | sim, envia quando voltar |
| Backup | manual, em Ajustes | nuvem + manual |

No modo local, faça backup toda semana.

## Ligar a nuvem (Supabase)
1. Crie um projeto em supabase.com.
2. Em **SQL Editor**, execute `supabase/migrations/0001_init.sql` (uma vez).
3. Copie `.env.example` para `.env` e preencha a URL e a chave **anon/publishable**. Nunca use a `service_role`.
4. Em **Authentication > URL Configuration**, coloque o endereço publicado em *Site URL*.
5. Publique de novo. No app, crie a conta e informe o nome da fazenda.
6. Depois de criar as contas necessárias, desligue novos cadastros em **Authentication** se não for vender o sistema ainda.

Já usou o modo local? Gere um backup antes e restaure depois de entrar na conta.

Backups automáticos do banco dependem do plano do Supabase; confira o seu e mantenha o backup manual.

## Desenvolvimento
```bash
npm install
npm run dev
npm test
npm run build
npm run e2e   # usa o Google Chrome instalado; rode depois do build
```
`npm run icons` recria os ícones e telas de abertura.

## Publicação (GitHub Pages)
O fluxo `.github/workflows/deploy.yml` publica a cada envio para `main`. No repositório:
**Settings > Pages > Source: GitHub Actions** e, para a nuvem, crie em **Variables**
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

## Segurança
Cada propriedade é isolada por políticas RLS; o aplicativo não apaga registros e o servidor
guarda cada alteração em `audit_log`. Os dados no aparelho não são criptografados pelo app:
use senha no celular.
