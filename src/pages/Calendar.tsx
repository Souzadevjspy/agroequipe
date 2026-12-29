import { Repeat } from 'lucide-react'
import { useState } from 'react'
import { addDays, addMonths, br, brShort, endOfMonth, longDate, monthName, range, startOfMonth, startOfWeek, weekday, WEEKDAYS } from '../lib/dates'
import { employed, key, planned, shortName } from '../lib/logic'
import { moveOff, repeatWeek, setPlan } from '../lib/repo'
import { STATUS, type Employee } from '../lib/types'
import { Comps } from '../ui/Comps'
import { Page } from '../ui/Page'
import { RecordSheet } from '../ui/RecordSheet'
import { Avatar, Button, Card, Field, Segmented, Sheet, Stepper, cx, useAction } from '../ui/components'
import { useStore, type Data } from '../ui/data'

/** O que mostrar em um dia: o lançamento real ou, se não houver, o planejado. */
function cell(data: Data, e: Employee, date: string) {
  const r = data.recs.get(key(e.id, date))
  if (r && r.status !== 'none') return { real: true, status: r.status, text: STATUS[r.status].short, style: STATUS[r.status].bg }
  if (!employed(e, date)) return null
  const off = planned(e, date, data.ov) === 'off'
  return { real: false, status: 'none' as const, plan: off ? 'off' : 'work', text: off ? 'F' : '·',
    style: off ? 'border-2 border-dashed border-blue-400 text-blue-700' : 'bg-gray-100 text-gray-400' }
}

export default function Calendar() {
  const data = useStore()
  const { employees, sectors, today } = data
  const [view, setView] = useState<'week' | 'month'>('week')
  const [ref, setRef] = useState(today)
  const [sector, setSector] = useState('')
  const [who, setWho] = useState('')
  const [day, setDay] = useState<string>()
  const [edit, setEdit] = useState<{ e: Employee; date: string }>()
  const [record, setRecord] = useState<{ e: Employee; date: string }>()
  const [repeating, setRepeating] = useState(false)
  const people = employees.filter((e) => (!sector || e.sector === sector) && (!who || e.id === who))
  const weekStart = startOfWeek(ref)
  const week = range(weekStart, addDays(weekStart, 6))
  const shown = people.filter((e) => week.some((d) => cell(data, e, d)))

  const dayCounts = (date: string) => {
    const c = { worked: 0, off: 0, absent: 0, plannedOff: 0 }
    for (const e of people) {
      const x = cell(data, e, date)
      if (!x) continue
      if (!x.real) { if (x.plan === 'off' && date >= today) c.plannedOff++; continue }
      const r = data.recs.get(key(e.id, date))!
      if (r.status === 'absent') c.absent++
      else if (r.status === 'off' || (r.status === 'swap' && r.planned === 'work')) c.off++
      else if (r.status !== 'justified') c.worked++
    }
    return c
  }

  return (
    <Page title="Calendário" subtitle="Escala planejada e realizada">
      <Segmented value={view} onChange={setView} options={[['week', 'Semana'], ['month', 'Mês']]} />
      <div className="flex gap-2">
        <select aria-label="Funcionário" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Todos</option>
          {employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{shortName(e)}</option>)}
        </select>
        {sectors.length > 0 && (
          <select aria-label="Setor" value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Todos os setores</option>
            {sectors.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>

      {view === 'week' ? (
        <>
          <Stepper label={`${brShort(weekStart)} a ${brShort(week[6])}`} onPrev={() => setRef(addDays(ref, -7))} onNext={() => setRef(addDays(ref, 7))} />
          <Card className="!p-2">
            <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(7,minmax(0,1fr))] items-center gap-1 text-center">
              <span />
              {week.map((d) => (
                <button key={d} type="button" onClick={() => setDay(d)} className={cx('rounded-lg py-1 text-xs font-semibold', d === today && 'bg-emerald-700 text-white')}>
                  {WEEKDAYS[weekday(d)]}<br />{d.slice(8)}
                </button>
              ))}
              {shown.map((e) => (
                <div key={e.id} className="contents">
                  <span className="truncate text-left text-sm font-semibold">{shortName(e)}</span>
                  {week.map((d) => {
                    const c = cell(data, e, d)
                    return c ? <button key={d} type="button" aria-label={`${e.full_name} ${br(d)}`} onClick={() => setEdit({ e, date: d })} className={cx('h-11 rounded-lg text-sm font-bold', c.style)}>{c.text}</button> : <span key={d} />
                  })}
                </div>
              ))}
            </div>
            {!shown.length && <p className="p-3 text-gray-500">Nenhum funcionário nesta semana.</p>}
          </Card>
          <Button kind="plain" className="w-full" disabled={!shown.length} onClick={() => setRepeating(true)}><Repeat /> Repetir esta semana nas próximas</Button>
        </>
      ) : (
        <>
          <Stepper label={monthName(ref)} onPrev={() => setRef(addMonths(ref, -1))} onNext={() => setRef(addMonths(ref, 1))} />
          <Card className="!p-2">
            <div className="grid grid-cols-7 gap-1 text-center">
              {[1, 2, 3, 4, 5, 6, 0].map((i) => <span key={i} className="text-xs font-semibold text-gray-500">{WEEKDAYS[i]}</span>)}
              {Array.from({ length: (weekday(startOfMonth(ref)) + 6) % 7 }, (_, i) => <span key={`x${i}`} />)}
              {range(startOfMonth(ref), endOfMonth(ref)).map((d) => {
                const c = dayCounts(d)
                return (
                  <button key={d} type="button" onClick={() => setDay(d)} aria-label={br(d)} className={cx('flex min-h-16 flex-col items-center gap-0.5 rounded-xl py-1', d === today ? 'bg-emerald-100' : 'bg-gray-50')}>
                    <span className="text-sm font-bold">{Number(d.slice(8))}</span>
                    {([['worked', 'bg-emerald-600'], ['off', 'bg-blue-600'], ['absent', 'bg-red-600']] as const).map(([k, bg]) =>
                      c[k] > 0 && <span key={k} className={cx('rounded-full px-1.5 text-[11px] font-bold leading-4 text-white', bg)}>{c[k]}</span>)}
                    {c.plannedOff > 0 && <span className="rounded-full border border-dashed border-blue-500 px-1.5 text-[11px] font-bold leading-4 text-blue-700">{c.plannedOff}</span>}
                  </button>
                )
              })}
            </div>
          </Card>
        </>
      )}

      <div className="flex flex-wrap gap-x-3 gap-y-1.5 px-1 text-[11px] font-semibold text-forest/65">
        {(['worked', 'off', 'worked_off', 'absent', 'justified', 'swap'] as const).map((s) => <span key={s} className="flex items-center gap-1"><span className={cx('size-2 rounded-full', STATUS[s].bg)} />{STATUS[s].label}</span>)}
        <span className="flex items-center gap-1"><span className="size-2 rounded-full border border-dashed border-blue-500" />Folga prevista</span>
      </div>

      <h2 className="text-lg font-bold">Folgas compensatórias</h2>
      <Comps employeeIds={new Set(people.map((e) => e.id))} />

      {day && (
        <Sheet title={br(day)} onClose={() => setDay(undefined)}>
          <p className="first-letter:uppercase text-gray-600">{longDate(day)}</p>
          {people.map((e) => {
            const c = cell(data, e, day)
            return c && (
              <button key={e.id} type="button" className="block w-full text-left" onClick={() => { setDay(undefined); setEdit({ e, date: day }) }}>
                <Card className="flex items-center gap-3">
                  <Avatar e={e} /><b className="min-w-0 flex-1 truncate">{shortName(e)}</b>
                  <span className={cx('rounded-full px-3 py-1 text-sm font-semibold', c.real ? STATUS[c.status].bg : c.style)}>
                    {c.real ? STATUS[c.status].label : c.plan === 'off' ? 'Folga prevista' : 'Trabalho previsto'}
                  </span>
                </Card>
              </button>
            )
          })}
        </Sheet>
      )}
      {edit && <PlanSheet {...edit} onClose={() => setEdit(undefined)} onRecord={() => { setRecord(edit); setEdit(undefined) }} />}
      {record && <RecordSheet employee={record.e} date={record.date} onClose={() => setRecord(undefined)} />}
      {repeating && <RepeatSheet weekStart={weekStart} ids={shown.filter((e) => e.active).map((e) => e.id)} onClose={() => setRepeating(false)} />}
    </Page>
  )
}

function PlanSheet({ e, date, onClose, onRecord }: { e: Employee; date: string; onClose: () => void; onRecord: () => void }) {
  const { ov, recs, today } = useStore()
  const plan = planned(e, date, ov)
  const [weeks, setWeeks] = useState(1)
  const [to, setTo] = useState('')
  const run = useAction()
  const real = recs.get(key(e.id, date))
  const done = async (p: Promise<boolean>) => (await p) && onClose()
  return (
    <Sheet title={`${shortName(e)} · ${brShort(date)}`} onClose={onClose}>
      <p>Escala planejada: <b>{plan === 'off' ? 'folga' : 'trabalho'}</b>{real && real.status !== 'none' && <> · aconteceu: <b>{STATUS[real.status].label}</b></>}</p>
      {date <= today && <Button className="w-full" onClick={onRecord}>Lançar o que aconteceu</Button>}
      {date >= today && (
        <Card className="space-y-3">
          <p className="font-bold">Programar</p>
          <Field label="Repetir toda semana">
            <select value={weeks} onChange={(x) => setWeeks(Number(x.target.value))}>
              <option value={1}>Somente este dia</option>
              {[4, 8, 12, 26, 52].map((n) => <option key={n} value={n}>Por {n} semanas</option>)}
            </select>
          </Field>
          <Button kind="soft" className="w-full" onClick={() => done(run(() => setPlan(e.id, date, plan === 'off' ? 'work' : 'off', weeks), 'Escala atualizada'))}>
            {plan === 'off' ? 'Mudar para trabalho' : 'Programar folga'}
          </Button>
          {plan === 'off' && (
            <>
              <Field label="Ou mudar esta folga para o dia"><input type="date" value={to} min={today} onChange={(x) => setTo(x.target.value)} /></Field>
              <Button kind="plain" className="w-full" disabled={!to} onClick={() => done(run(() => moveOff(e.id, date, to), 'Folga alterada'))}>Alterar data da folga</Button>
            </>
          )}
          <p className="text-sm text-gray-500">Para mudar a folga fixa da semana, edite o cadastro na aba Equipe.</p>
        </Card>
      )}
    </Sheet>
  )
}

function RepeatSheet({ weekStart, ids, onClose }: { weekStart: string; ids: string[]; onClose: () => void }) {
  const [weeks, setWeeks] = useState(4)
  const run = useAction()
  return (
    <Sheet title="Repetir escala" onClose={onClose}>
      <p>As folgas planejadas da semana de {br(weekStart)} serão copiadas para as semanas seguintes, de {ids.length} funcionário(s).</p>
      <Field label="Quantas semanas"><select value={weeks} onChange={(x) => setWeeks(Number(x.target.value))}>{[1, 2, 4, 8, 12, 26].map((n) => <option key={n}>{n}</option>)}</select></Field>
      <Button className="w-full" onClick={async () => (await run(() => repeatWeek(ids, weekStart, weeks), 'Escala repetida')) && onClose()}>Repetir</Button>
    </Sheet>
  )
}
