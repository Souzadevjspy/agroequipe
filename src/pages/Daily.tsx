import { CalendarDays, Check, CheckCheck, ChevronLeft, ChevronRight, Coffee, ListChecks, MoreHorizontal, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { addDays, br, longDate, startOfWeek, weekday, WEEKDAYS } from '../lib/dates'
import { employed, isFlexible, key, offsInWeek, planned, shortName } from '../lib/logic'
import { saveMany, saveRecord } from '../lib/repo'
import { STATUS, type Employee, type Status } from '../lib/types'
import { RecordSheet } from '../ui/RecordSheet'
import { Page } from '../ui/Page'
import { Avatar, Button, Card, cx, useAction } from '../ui/components'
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
    <Page title="Lançamentos" subtitle={longDate(date)}>
      <Card className="space-y-2 !p-3">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Anterior" onClick={() => setDate(addDays(date, -1))} className="grid size-10 place-items-center rounded-full bg-canvas"><ChevronLeft size={20} /></button>
          <label className="relative flex items-center gap-2 text-sm font-bold">
            <CalendarDays size={18} className="text-emerald-700" />{br(date)}{date === today ? ' · hoje' : ''}
            <input type="date" aria-label="Escolher data" value={date} max={today} onChange={(x) => setDate(x.target.value)} className="!absolute inset-0 !h-full !min-h-0 opacity-0" />
          </label>
          <button type="button" aria-label="Próximo" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="grid size-10 place-items-center rounded-full bg-canvas"><ChevronRight size={20} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i)).map((d) => (
            <button key={d} type="button" disabled={d > today} onClick={() => setDate(d)} aria-label={br(d)} aria-pressed={d === date}
              className={cx('rounded-2xl py-2 text-center', d === date ? 'bg-forest text-white' : d === today ? 'bg-emerald-100' : '')}>
              <span className="block text-[10px] font-bold uppercase opacity-60">{WEEKDAYS[weekday(d)]}</span>
              <span className="block text-base font-extrabold">{Number(d.slice(8))}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 px-1">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100"><div className="h-full rounded-full bg-lime transition-all duration-500" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} /></div>
          <span className="text-xs font-bold text-forest/55">{done} de {rows.length} lançados</span>
        </div>
      </Card>
      {sectors.length > 1 && (
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4">
          {['', ...sectors].map((v) => (
            <button key={v} type="button" onClick={() => setSector(v)} aria-pressed={sector === v}
              className={cx('min-h-10 shrink-0 rounded-full px-4 text-sm font-bold', sector === v ? 'bg-forest text-white' : 'bg-white shadow-card')}>{v || 'Todos'}</button>
          ))}
        </div>
      )}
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
          <Card key={e.id} data-testid="row" className={cx('space-y-3 !p-3.5', drafted && 'ring-2 ring-lime')}>
            <div className="flex items-center gap-3">
              {selected && <input type="checkbox" aria-label={`Selecionar ${e.full_name}`} checked={selected.has(e.id)} onChange={() => toggle(e.id)} />}
              <Avatar e={e} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{shortName(e)}</p>
                <p className="truncate text-xs font-medium text-forest/50">{isFlexible(e, date) ? `Folgas na semana: ${offsInWeek(recs, e.id, date)} de 2` : plan === 'off' ? 'Dia de folga' : e.job_title || 'Dia de trabalho'}{rec?.note ? ` · ${rec.note}` : ''}</p>
              </div>
              {status !== 'none' && <span className={cx('rounded-full px-3 py-1 text-right text-xs font-bold', STATUS[status].soft)}>{drafted ? 'A confirmar' : STATUS[status].label}</span>}
              {!selected && <button type="button" onClick={() => setEditing(e)} aria-label={`Mais opções para ${e.full_name}`} className="grid size-10 shrink-0 place-items-center rounded-full bg-canvas"><MoreHorizontal size={20} /></button>}
            </div>
            {rec?.status === 'worked_off' && <p className="rounded-xl bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800">{rec.comp_date ? `Descanso marcado: ${br(rec.comp_date)}` : 'Toque em ••• para marcar o dia de descanso.'}</p>}
            {!selected && (
              <div className="grid grid-cols-3 gap-2">
                {quick.map((s) => {
                  const Icon = s === 'worked' ? Check : s === 'worked_off' ? Sun : s === 'off' ? Coffee : X
                  return (
                    <button key={s} type="button" onClick={() => pick(e, s)} aria-pressed={status === s}
                      className={cx('flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-1 text-sm font-bold leading-tight', status === s ? STATUS[s].bg : 'bg-canvas text-forest/70')}>
                      <Icon size={17} strokeWidth={2.6} className="shrink-0" />{s === 'worked_off' ? 'Na folga' : STATUS[s].label}
                    </button>
                  )
                })}
              </div>
            )}
          </Card>
        )
      })}

      {(draft.size > 0 || !!selected?.size) && (
        <div data-unsaved className="sheet fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 mx-auto max-w-lg px-3">
          <Card className="space-y-2 !bg-forest text-white shadow-xl">
            {draft.size > 0 ? (
              <>
                <p className="text-center text-sm">Ajuste as exceções acima e confirme.</p>
                <div className="flex gap-2">
                  <Button kind="plain" onClick={() => setDraft(new Map())}>Cancelar</Button>
                  <Button className="flex-1 !bg-lime !text-forest" onClick={confirmDraft}>Confirmar {draft.size}</Button>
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
