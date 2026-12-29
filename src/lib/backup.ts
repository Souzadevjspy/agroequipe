import { db, TABLES } from './db'

export async function exportBackup() {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = (await db.table(t).toArray()).map(({ dirty: _d, ...row }) => row)
  return JSON.stringify({ app: 'agroequipe', version: 1, at: new Date().toISOString(), data })
}

/** Mescla o backup: nunca apaga e mantém a versão mais recente de cada registro. */
export async function importBackup(text: string) {
  let parsed: any
  try { parsed = JSON.parse(text) } catch { throw new Error('Arquivo de backup inválido.') }
  if (parsed?.app !== 'agroequipe' || !parsed.data) throw new Error('Este arquivo não é um backup do AgroEquipe.')
  let n = 0
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      for (const row of parsed.data[t] ?? []) {
        if (typeof row?.id !== 'string' || typeof row.updated_at !== 'string') throw new Error('Backup corrompido.')
        const cur = await db.table(t).get(row.id)
        if (cur && cur.updated_at >= row.updated_at) continue
        await db.table(t).put({ ...row, dirty: 1 })
        n++
      }
    }
  })
  return n
}
