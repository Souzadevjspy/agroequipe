import { AlertTriangle, ArrowRight, Check, ChevronRight, Info, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { brShort, longDate, periodRange, range, type Period } from '../lib/dates'
import { alerts, cameToWork, employed, key, missingOn, rested, shortName, type Alert } from '../lib/logic'
import { STATUS, type Rec } from '../lib/types'
import { Page } from '../ui/Page'
import { Avatar, Button, Card, Segmented, Sheet, cx } from '../ui/components'
import { useStore } from '../ui/data'

export default function Home() {
  const { employees, active, records, recs, ov, settings, today } = useStore()
  const nav = useNavigate()
  const [period, setPeriod] = useState<Period>('day')
  const [detail, setDetail] = useState<{ title: string; lines: [string, string][] }>()
  const [allAlerts, setAllAlerts] = useState(false)
  const [from, to] = periodRange(period, today)
  const inRange = records.filter((r) => r.date >= from && r.date <= to)
  const name = new Map(employees.map((e) => [e.id, shortName(e)]))
  const list = alerts(employees, records, ov, settings, today)

  const group = (title: string, test: (r: Rec) => boolean) => {
    const by = new Map<string, string[]>()
    for (const r of inRange.filter(test).sort((a, b) => a.date.localeCompare(b.date)))
      by.set(r.employee_id, [...(by.get(r.employee_id) ?? []), brShort(r.date)])
    return { title, count: by.size, lines: [...by].map(([id, d]) => [name.get(id) ?? '?', d.join(', ')] as [string, string]) }
  }
  const pendingLines: [string, string][] = range(from, to < today ? to : today)
    .flatMap((d) => missingOn(active, recs, d).map((e) => [shortName(e), brShort(d)] as [string, string]))

  const cards = [
    { ...group('Trabalharam', cameToWork), dot: 'bg-emerald-600' },
    { ...group('Folgaram', rested), dot: 'bg-blue-600' },
    { ...group('Na folga', (r) => r.status === 'worked_off'), dot: 'bg-orange-500' },
    { ...group('Faltaram', (r) => r.status === 'absent'), dot: 'bg-red-600' },
  ]

  const team = active.filter((e) => employed(e, today))
  const done = team.filter((e) => (recs.get(key(e.id, today))?.status ?? 'none') !== 'none').length
  const pct = team.length ? done / team.length : 0
  const complete = team.length > 0 && done === team.length

  const hero = !active.length ? (
    <Card className="space-y-3 py-8 text-center">
      <p className="text-xl font-extrabold">Vamos começar</p>
      <p className="text-forest/60">Cadastre os funcionários da fazenda. Depois, o lançamento do dia leva poucos toques.</p>
      <Button className="w-full" onClick={() => nav('/equipe?novo=1')}><UserPlus size={20} /> Cadastrar funcionário</Button>
    </Card>
  ) : (
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-4">
        <div className="relative size-24 shrink-0">
          <svg viewBox="0 0 36 36" className="size-full -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" className="stroke-emerald-100" />
            {pct > 0 && <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" strokeLinecap="round" pathLength="100" strokeDasharray={`${pct * 100} 100`} className="stroke-lime transition-all duration-500" />}
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            {complete ? <Check size={34} strokeWidth={3} className="text-forest" /> : <span className="text-2xl font-extrabold">{done}<span className="text-base text-forest/40">/{team.length}</span></span>}
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-forest/45">Hoje</p>
          <p className="text-xl font-extrabold leading-tight">{complete ? 'Tudo lançado' : `Faltam ${team.length - done} lançamento${team.length - done === 1 ? '' : 's'}`}</p>
          <p className="text-sm text-forest/55">{active.length} funcionário{active.length === 1 ? '' : 's'} ativo{active.length === 1 ? '' : 's'}</p>
        </div>
      </div>
      <Button className="min-h-14 w-full" onClick={() => nav('/lancamentos')}>Lançamento rápido <ArrowRight size={20} /></Button>
    </Card>
  )

  return (
    <Page title={settings.farm_name} subtitle={longDate(today)} hero={hero}>
      {team.length > 0 && (
        <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 py-1">
          {team.map((e) => {
            const status = recs.get(key(e.id, today))?.status ?? 'none'
            return (
              <Link key={e.id} to={`/equipe/${e.id}`} className="w-16 shrink-0 text-center">
                <span className="relative mx-auto block w-fit">
                  <Avatar e={e} size="size-14" />
                  <span className={cx('absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-canvas text-[10px] font-extrabold', STATUS[status].bg)}>{STATUS[status].short}</span>
                </span>
                <span className="mt-1 block truncate text-xs font-semibold">{shortName(e)}</span>
              </Link>
            )
          })}
        </div>
      )}

      <Card className="space-y-3">
        <Segmented value={period} onChange={setPeriod} options={[['day', 'Hoje'], ['week', 'Semana'], ['month', 'Mês']]} />
        <div className="grid grid-cols-4 divide-x divide-forest/10">
          {cards.map((c) => (
            <button key={c.title} type="button" className="px-1 py-2 text-center" onClick={() => setDetail(c)}>
              <p className="text-3xl font-extrabold">{c.count}</p>
              <p className="mt-1 flex items-center justify-center gap-1 text-[11px] font-semibold text-forest/60"><span className={cx('size-1.5 shrink-0 rounded-full', c.dot)} />{c.title}</p>
            </button>
          ))}
        </div>
        {pendingLines.length > 0 && (
          <button type="button" onClick={() => setDetail({ title: 'Lançamentos pendentes', lines: pendingLines })}
            className="flex w-full items-center justify-between rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
            {pendingLines.length} lançamento{pendingLines.length === 1 ? '' : 's'} pendente{pendingLines.length === 1 ? '' : 's'} <ChevronRight size={18} />
          </button>
        )}
      </Card>

      <div className="flex items-baseline justify-between px-1 pt-1">
        <h2 className="text-lg font-extrabold">Alertas</h2>
        <span className="text-sm font-semibold text-forest/45">{list.length || 'Tudo em ordem'}</span>
      </div>
      {list.length > 0 && (
        <Card className="divide-y divide-forest/5 !p-0">
          {(allAlerts ? list : list.slice(0, 4)).map((a) => <AlertRow key={a.id} a={a} />)}
          {list.length > 4 && <button type="button" className="min-h-12 w-full text-sm font-bold text-emerald-700" onClick={() => setAllAlerts(!allAlerts)}>{allAlerts ? 'Mostrar menos' : `Ver todos (${list.length})`}</button>}
        </Card>
      )}

      {detail && (
        <Sheet title={detail.title} onClose={() => setDetail(undefined)}>
          {!detail.lines.length && <p className="text-forest/55">Ninguém neste período.</p>}
          {detail.lines.map(([n, d], i) => <Card key={i} className="flex justify-between gap-3"><b>{n}</b><span className="text-right text-forest/55">{d}</span></Card>)}
        </Sheet>
      )}
    </Page>
  )
}

function AlertRow({ a }: { a: Alert }) {
  const to = a.group === 'missing' ? `/lancamentos?data=${a.date}` : `/equipe/${a.employeeId}`
  const Icon = a.level === 'info' ? Info : AlertTriangle
  return (
    <Link to={to} className="flex items-center gap-3 p-4">
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-2xl', a.level === 'high' ? 'bg-red-50 text-red-600' : a.level === 'warn' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-700')}><Icon size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{a.title}</span><span className="block text-xs text-forest/55">{a.detail}</span></span>
      <ChevronRight size={18} className="shrink-0 text-forest/30" />
    </Link>
  )
}
