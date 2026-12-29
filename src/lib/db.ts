import Dexie, { type Table } from 'dexie'
import type { Employee, HistoryEntry, Override, Rec, Settings } from './types'

export type Local<T> = T & { dirty: 0 | 1 }
export const TABLES = ['employees', 'records', 'overrides', 'settings', 'history'] as const
export type TableName = (typeof TABLES)[number]

export class AgroDB extends Dexie {
  employees!: Table<Local<Employee>, string>
  records!: Table<Local<Rec>, string>
  overrides!: Table<Local<Override>, string>
  settings!: Table<Local<Settings>, string>
  history!: Table<Local<HistoryEntry>, string>
  meta!: Table<{ key: string; value: number }, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({
      employees: 'id, dirty',
      records: 'id, employee_id, date, dirty',
      overrides: 'id, employee_id, date, dirty',
      settings: 'id, dirty',
      history: 'id, employee_id, updated_at, dirty',
      meta: 'key',
    })
  }
}

/** Um banco por propriedade: os dados nunca se misturam no mesmo aparelho. */
export let db: AgroDB
export let author = 'Administração'
export function openDb(orgId: string, who = 'Administração') {
  author = who
  if (db?.name !== `agroequipe-${orgId}`) {
    db?.close()
    db = new AgroDB(`agroequipe-${orgId}`)
  }
  return db
}
