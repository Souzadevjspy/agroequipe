// Sincronização contra o SQL de produção (Postgres em memória), com RLS ligado.
import 'fake-indexeddb/auto'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { AgroDB, db, openDb } from '../src/lib/db'
import { saveEmployee, saveRecord } from '../src/lib/repo'
import { pendingCount, syncNow } from '../src/lib/sync'
import { today } from '../src/lib/dates'

const pg = new PGlite()
const ANA = '00000000-0000-0000-0000-00000000000a'
const BIA = '00000000-0000-0000-0000-00000000000b'
let orgA = '', orgB = ''

async function as<T = any>(user: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user])
    await tx.exec('set local role authenticated')
    return (await tx.query<any>(sql, params)).rows as T[]
  })
}

/** Imita o trecho da API do Supabase que a sincronização usa. */
function client(user: string): any {
  return {
    from(table: string) {
      const where: string[] = [], params: unknown[] = []
      let limit = '', order = ''
      const q: any = {
        select: () => q,
        eq(c: string, v: unknown) { params.push(v); where.push(`${c} = $${params.length}`); return q },
        gt(c: string, v: unknown) { params.push(v); where.push(`${c} > $${params.length}`); return q },
        in(c: string, v: unknown[]) { where.push(`${c} in (${v.map((x) => { params.push(x); return `$${params.length}` })})`); return q },
        order(c: string) { order = `order by ${c}`; return q },
        limit(n: number) { limit = `limit ${n}`; return q },
        then(ok: any) {
          return as(user, `select to_jsonb(t) j from public.${table} t where ${where.join(' and ')} ${order} ${limit}`, params)
            .then((r: any[]) => ({ data: r.map((x) => x.j), error: null }), (error) => ({ data: null, error })).then(ok)
        },
        upsert(rows: any[], opts: any) {
          return {
            select: async () => {
              const cols = Object.keys(rows[0])
              const action = opts.ignoreDuplicates ? 'nothing' : `update set ${cols.map((c) => `${c} = excluded.${c}`)}`
              try {
                const data = await as(user, `insert into public.${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${table}, $1::jsonb) on conflict (${opts.onConflict}) do ${action} returning id`, [JSON.stringify(rows)])
                return { data, error: null }
              } catch (error) { return { data: null, error } }
            },
          }
        },
      }
      return q
    },
  }
}

beforeAll(async () => {
  await pg.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${ANA}'), ('${BIA}');`)
  await pg.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'))
  orgA = (await as(ANA, `select public.create_organization('Fazenda A') id`))[0].id
  orgB = (await as(BIA, `select public.create_organization('Fazenda B') id`))[0].id
})

describe('nuvem', () => {
  let employee = ''
  const phone2 = new AgroDB('phone2')

  it('envia o que foi lançado offline e outro aparelho recebe', async () => {
    openDb(orgA)
    employee = await saveEmployee({ full_name: 'Zé', nickname: '', photo: '', job_title: '', sector: '', hired_on: '', rest_days: [0, 6], rest_from: today(), notes: '', active: true })
    await saveRecord({ employeeId: employee, date: today(), status: 'absent' })
    expect(await pendingCount()).toBeGreaterThan(0)
    await syncNow(client(ANA), orgA)
    expect(await pendingCount()).toBe(0)
    await syncNow(client(ANA), orgA, phone2)
    expect(await phone2.employees.count()).toBe(1)
    expect((await phone2.records.toArray())[0].status).toBe(db ? (await db.records.toArray())[0].status : '')
    await syncNow(client(ANA), orgA) // repetir não duplica
    expect((await as(ANA, 'select * from records')).length).toBe(1)
  })

  it('envio atrasado não sobrescreve correção mais recente', async () => {
    const old = (await phone2.records.toArray())[0]
    await new Promise((r) => setTimeout(r, 5))
    await saveRecord({ employeeId: employee, date: today(), status: 'justified' })
    await syncNow(client(ANA), orgA)
    await phone2.records.put({ ...old, note: 'versão velha', dirty: 1 })
    await syncNow(client(ANA), orgA, phone2)
    expect((await as(ANA, 'select status, note from records'))[0]).toMatchObject({ status: 'justified', note: '' })
    expect((await phone2.records.toArray())[0]).toMatchObject({ status: 'justified', dirty: 0 })
  })

  it('isola propriedades e impede apagar ou adulterar histórico', async () => {
    for (const t of ['employees', 'records', 'history', 'audit_log', 'organizations'])
      expect((await as(BIA, `select * from ${t}`)).length).toBe(t === 'organizations' ? 1 : 0)
    await expect(as(BIA, `insert into records (org_id,id,employee_id,date,status,planned,updated_at) values ($1,'x','${employee}',current_date,'worked','work',now())`, [orgA])).rejects.toThrow(/row-level security/)
    // Nem usando a própria organização dá para apontar para o funcionário de outra.
    await expect(as(BIA, `insert into records (org_id,id,employee_id,date,status,planned,updated_at) values ($1,'x','${employee}',current_date,'worked','work',now())`, [orgB])).rejects.toThrow(/foreign key/)
    expect((await as(BIA, `update employees set full_name = 'x' returning id`)).length).toBe(0)
    await expect(as(ANA, 'delete from records')).rejects.toThrow(/permission denied/)
    await expect(as(ANA, `update history set summary = 'x'`)).rejects.toThrow(/permission denied/)
    await expect(as(ANA, `delete from audit_log`)).rejects.toThrow(/permission denied/)
    await expect(as(ANA, `insert into org_members values ('${orgB}', '${ANA}')`)).rejects.toThrow(/permission denied/)
    expect((await as(ANA, 'select * from audit_log')).length).toBeGreaterThan(0)
  })
})
