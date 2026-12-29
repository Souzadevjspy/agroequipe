import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { db } from '../lib/db'
import { today } from '../lib/dates'
import { index } from '../lib/logic'
import { DEFAULT_SETTINGS } from '../lib/types'

function useData() {
  const raw = useLiveQuery(async () => ({
    employees: await db.employees.toArray(),
    records: await db.records.toArray(),
    overrides: await db.overrides.toArray(),
    settings: await db.settings.get('settings'),
  }), [db.name])
  // O dia vira mesmo com o app aberto.
  const [now, setNow] = useState(today())
  useEffect(() => {
    const tick = () => setNow(today())
    const h = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(h); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return useMemo(() => {
    if (!raw) return null
    const employees = [...raw.employees].sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'))
    return {
      employees,
      active: employees.filter((e) => e.active),
      sectors: [...new Set(employees.map((e) => e.sector).filter(Boolean))].sort(),
      records: raw.records,
      recs: index(raw.records),
      ov: index(raw.overrides),
      settings: raw.settings ?? DEFAULT_SETTINGS,
      today: now,
    }
  }, [raw, now])
}

export type Data = NonNullable<ReturnType<typeof useData>>
const Ctx = createContext<Data>(null!)
export const useStore = () => useContext(Ctx)
export function DataProvider({ children }: { children: ReactNode }) {
  const data = useData()
  if (!data) return <div className="p-10 text-center text-gray-500">Carregando…</div>
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>
}
