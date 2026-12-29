import { CheckCheck, ListChecks, MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { addDays, br, longDate } from '../lib/dates'
import { employed, key, planned, shortName } from '../lib/logic'
import { saveMany, saveRecord } from '../lib/repo'
import { STATUS, type Employee, type Status } from '../lib/types'
import { RecordSheet } from '../ui/RecordSheet'
import { Page } from '../ui/Page'
import { Avatar, Button, Card, Stepper, cx, useAction } from '../ui/components'
import { useStore } from '../ui/data'

export default function Daily() {
  const { employees, sectors, recs, ov, today } = useStore()
  const [params, setParams] = useSearchParams()
  const asked = params.get('data') ?? today
  const date = asked > today ? today : asked
  const [sector, setSector] = useState('')
  const [editing, setEditing] = useState<Employee>()
  const [draft, setDraft] = useState<Map<string, Status>>(new Map())
  const [selected, setSelected] = useState<Set<string> | null>(null)
  const run = useAction()
  const setDate = (d: string) => {
    if (!d) return
    setDraft(new Map()); setSelected(null)
    setParams(d === today ? {} : { data: d }, { replace: true })
  }

  const rows = employees.filter((e) => (!sector || e.sector === sector) && (employed(e, date) || (recs.get(key(e.id, date))?.status ?? 'none') !== 'none'))
  const info = (e: Employee) => {
    const rec = recs.get(key(e.id, date))
    const has = !!rec && rec.status !== 'none'
    return { rec, has, plan: has ? rec.planned : planned(e, date, ov) }
  }
  const done = rows.filter((e) => info(e).has).length

  const markPlanned = () => {
    const next = new Map(draft)
    for (const e of rows) { const i = info(e); if (!i.has && i.plan === 'work') next.set(e.id, 'worked') }
    if (next.size === draft.size) return void run(async () => { throw new Error('Todos os previstos já foram lançados.') })
    setDraft(next)
  }
  const plannedOffs = rows.filter((e) => { const i = info(e); return !i.has && i.plan === 'off' && !draft.has(e.id) })
  const pick = (e: Employee, status: Status) => {
    if (draft.has(e.id)) {
      const next = new Map(draft)
      next.get(e.id) === status ? next.delete(e.id) : next.set(e.id, status)
      setDraft(next)
    } else void run(() => saveRecord({ employeeId: e.id, date, status }))
  }
  const confirmDraft = async () => {
    if (await run(() => saveMany([...draft].map(([employeeId, status]) => ({ employeeId, date, status }))), `${draft.size} lançamento(s) confirmados`)) setDraft(new Map())
  }
  const applySelected = async (status: Status) => {
    if (await run(() => saveMany([...selected!].map((employeeId) => ({ employeeId, date, status }))), `${selected!.size} lançamento(s) salvos`)) setSelected(null)
  }
  const toggle = (id: string) => {
    const next = new Set(selected)
    next.delete(id) || next.add(id)
    setSelected(next)
  }

  return (
    <Page title="Lançamentos">
      <Stepper label={<>{longDate(date)}<br /><span className="text-sm font-normal text-gray-500">{date === today ? 'Hoje · ' : ''}{done} de {rows.length} lançados</span></>}
        onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} nextDisabled={date >= today} />
      <div className="flex gap-2">
        <input type="date" aria-label="Escolher data" value={date} max={today} onChange={(x) => setDate(x.target.value)} />
        {sectors.length > 0 && (
          <select aria-label="Setor" value={sector} onChange={(x) => setSector(x.target.value)}>
            <option value="">Todos os setores</option>
            {sectors.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>
      {!rows.length && <Card className="text-gray-500">Nenhum funcionário ativo nesta data. Cadastre na aba Equipe.</Card>}
      {rows.length > 0 && (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={markPlanned}><CheckCheck /> Marcar previstos presentes</Button>
          <Button kind="plain" aria-label="Selecionar vários" aria-pressed={!!selected} className={cx(selected && '!bg-emerald-100')}
            onClick={() => { setSelected(selected ? null : new Set()); setDraft(new Map()) }}><ListChecks /></Button>
        </div>
      )}
      {plannedOffs.length > 0 && !selected && (
        <Button kind="plain" className="w-full" onClick={() => setDraft(new Map([...draft, ...plannedOffs.map((e) => [e.id, 'off'] as [string, Status])]))}>
          Marcar folgas previstas ({plannedOffs.length})
        </Button>
      )}
      {selected && <Button kind="soft" className="w-full" onClick={() => setSelected(new Set(rows.map((e) => e.id)))}>Selecionar todos</Button>}

      {rows.map((e) => {
        const { rec, has, plan } = info(e)
        const drafted = draft.get(e.id)
        const status: Status = drafted ?? (has ? rec!.status : 'none')
        const compRest = ov.get(key(e.id, date))?.reason === 'compensation'
        const quick: Status[] = [plan === 'off' && !compRest ? 'worked_off' : 'worked', 'off', 'absent']
        return (
          <Card key={e.id} data-testid="row" className={cx('space-y-3', drafted && 'ring-2 ring-emerald-500')}>
            <div className="flex items-center gap-3">
              {selected && <input type="checkbox" aria-label={`Selecionar ${e.full_name}`} checked={selected.has(e.id)} onChange={() => toggle(e.id)} />}
              <Avatar e={e} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{shortName(e)}</p>
                <p className="truncate text-sm text-gray-500">Previsto: {plan === 'off' ? 'folga' : 'trabalho'}{rec?.note ? ` · ${rec.note}` : ''}</p>
              </div>
              <span className={cx('rounded-full px-3 py-1 text-right text-sm font-semibold', STATUS[status].soft)}>{drafted ? 'A confirmar' : STATUS[status].label}</span>
            </div>
            {rec?.status === 'worked_off' && <p className="text-sm text-orange-700">{rec.comp_date ? `Descanso marcado: ${br(rec.comp_date)}` : 'Toque em “•••” para marcar o dia de descanso.'}</p>}
            {!selected && (
              <div className="grid grid-cols-[1fr_1fr_1fr_3rem] gap-2">
                {quick.map((s) => (
                  <button key={s} type="button" onClick={() => pick(e, s)} aria-pressed={status === s}
                    className={cx('min-h-12 rounded-xl px-1 text-sm font-semibold leading-tight', status === s ? STATUS[s].bg : STATUS[s].soft)}>
                    {s === 'worked_off' ? 'Trab. na folga' : STATUS[s].label}
                  </button>
                ))}
                <button type="button" onClick={() => setEditing(e)} aria-label={`Mais opções para ${e.full_name}`} className="grid min-h-12 place-items-center rounded-xl bg-gray-100"><MoreHorizontal /></button>
              </div>
            )}
          </Card>
        )
      })}

      {(draft.size > 0 || !!selected?.size) && (
        <div className="sheet fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-20 mx-auto max-w-lg px-3">
          <Card className="space-y-2 !bg-gray-900 text-white shadow-xl">
            {draft.size > 0 ? (
              <>
                <p className="text-center text-sm">Ajuste as exceções acima e confirme.</p>
                <div className="flex gap-2">
                  <Button kind="plain" onClick={() => setDraft(new Map())}>Cancelar</Button>
                  <Button className="flex-1 !bg-emerald-500" onClick={confirmDraft}>Confirmar {draft.size}</Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-center text-sm">{selected!.size} selecionado(s). Marcar como:</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['worked', 'off', 'worked_off', 'absent', 'justified', 'none'] as Status[]).map((s) =>
                    <button key={s} type="button" onClick={() => applySelected(s)} className={cx('min-h-12 rounded-xl px-1 text-sm font-semibold leading-tight', STATUS[s].bg)}>{STATUS[s].label}</button>)}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
      {(draft.size > 0 || !!selected?.size) && <div className="h-40" />}
      {editing && <RecordSheet employee={editing} date={date} onClose={() => { setEditing(undefined); setDraft((d) => { const n = new Map(d); n.delete(editing.id); return n }) }} />}
    </Page>
  )
}
