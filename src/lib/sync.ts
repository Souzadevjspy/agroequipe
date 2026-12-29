import type { SupabaseClient } from '@supabase/supabase-js'
import { db, TABLES, type AgroDB, type TableName } from './db'

const PAGE = 500
const strip = ({ dirty: _d, org_id: _o, seq: _s, ...row }: any) => row
const conflictKey = 'org_id,id'
/** Linha do servidor no formato local (datas de alteração sempre em ISO, para comparar como texto). */
const fromServer = (row: any) => ({ ...strip(row), updated_at: new Date(row.updated_at).toISOString(), dirty: 0 })

export async function pendingCount(d: AgroDB = db) {
  let n = 0
  for (const t of TABLES) n += await d.table(t).where('dirty').equals(1).count()
  return n
}

async function push(client: SupabaseClient, orgId: string, d: AgroDB, name: TableName) {
  const table = d.table(name)
  const rows = await table.where('dirty').equals(1).toArray()
  for (let i = 0; i < rows.length; i += PAGE) {
    const batch = rows.slice(i, i + PAGE)
    const payload = batch.map((r) => ({ ...strip(r), org_id: orgId }))
    const { data, error } = await client.from(name)
      .upsert(payload, { onConflict: conflictKey, ignoreDuplicates: name === 'history' })
      .select('id')
    if (error) throw error
    // O servidor recusa versões mais antigas que a dele: nesse caso vale a do servidor.
    const accepted = new Set((data ?? []).map((r: any) => r.id))
    const rejected = name === 'history' ? [] : batch.filter((r) => !accepted.has(r.id)).map((r) => r.id)
    let server: any[] = []
    if (rejected.length) {
      const res = await client.from(name).select('*').eq('org_id', orgId).in('id', rejected)
      if (res.error) throw res.error
      server = res.data ?? []
    }
    await d.transaction('rw', table, async () => {
      for (const sent of batch) {
        const cur = await table.get(sent.id)
        if (!cur || cur.updated_at !== sent.updated_at) continue // editado durante o envio
        const theirs = server.find((s) => s.id === sent.id)
        await table.put(theirs ? fromServer(theirs) : { ...cur, dirty: 0 })
      }
    })
  }
}

async function pull(client: SupabaseClient, orgId: string, d: AgroDB, name: TableName) {
  const table = d.table(name)
  const saved = (await d.meta.get(name))?.value ?? 0
  // Pequena sobreposição para não perder gravações simultâneas de outro aparelho.
  let cursor = Math.max(0, saved - 200)
  for (;;) {
    const { data, error } = await client.from(name).select('*').eq('org_id', orgId).gt('seq', cursor).order('seq').limit(PAGE)
    if (error) throw error
    if (!data?.length) return
    await d.transaction('rw', table, d.meta, async () => {
      for (const row of data) {
        const cur = await table.get(row.id)
        const incoming = fromServer(row)
        if (!cur || !cur.dirty || cur.updated_at < incoming.updated_at) await table.put(incoming)
      }
      cursor = Number(data[data.length - 1].seq)
      await d.meta.put({ key: name, value: Math.max(cursor, saved) })
    })
    if (data.length < PAGE) return
  }
}

export async function syncNow(client: SupabaseClient, orgId: string, d: AgroDB = db) {
  // A ordem respeita as chaves estrangeiras (funcionários primeiro).
  for (const t of TABLES) await push(client, orgId, d, t)
  for (const t of TABLES) await pull(client, orgId, d, t)
}
