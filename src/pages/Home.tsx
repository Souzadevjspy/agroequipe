import { AlertTriangle, Bell, CalendarCheck, CheckCircle2, ClipboardList, Coffee, Info, Sun, UserPlus, Users, UserX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { brShort, longDate, periodRange, range, type Period } from '../lib/dates'
import { alerts, cameToWork, missingOn, rested, shortName, type Alert } from '../lib/logic'
import type { Rec } from '../lib/types'
import { Page } from '../ui/Page'
import { Button, Card, Segmented, Sheet, cx } from '../ui/components'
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
    { ...group('Trabalharam', cameToWork), icon: CheckCircle2, tone: 'text-emerald-600' },
    { ...group('Folgaram', rested), icon: Coffee, tone: 'text-blue-600' },
    { ...group('Trabalharam na folga', (r) => r.status === 'worked_off'), icon: Sun, tone: 'text-orange-500' },
    { ...group('Faltaram', (r) => r.status === 'absent'), icon: UserX, tone: 'text-red-600' },
  ]

  return (
    <Page title="AgroEquipe">
      <p className="text-gray-600 first-letter:uppercase">{longDate(today)} · {settings.farm_name}</p>
      {!active.length ? (
        <Card className="space-y-3 text-center">
          <Users className="mx-auto text-emerald-700" size={40} />
          <p>Comece cadastrando os funcionários da fazenda.</p>
          <Button className="w-full" onClick={() => nav('/equipe?novo=1')}><UserPlus /> Cadastrar funcionário</Button>
        </Card>
      ) : (
        <Button className="min-h-16 w-full text-lg" onClick={() => nav('/lancamentos')}><ClipboardList /> Lançamento rápido</Button>
      )}

      <Segmented value={period} onChange={setPeriod} options={[['day', 'Hoje'], ['week', 'Semana'], ['month', 'Mês']]} />

      <div className="grid grid-cols-2 gap-3">
        <Link to="/equipe"><Card className="h-full"><Users className="text-emerald-700" /><p className="text-4xl font-bold">{active.length}</p><p className="text-sm text-gray-600">Funcionários ativos</p></Card></Link>
        <button type="button" className="text-left" onClick={() => setDetail({ title: 'Lançamentos pendentes', lines: pendingLines })}>
          <Card className={cx('h-full', pendingLines.length > 0 && 'ring-2 ring-amber-400')}><CalendarCheck className="text-gray-500" /><p className="text-4xl font-bold">{pendingLines.length}</p><p className="text-sm text-gray-600">Lançamentos pendentes</p></Card>
        </button>
        {cards.map((c) => (
          <button key={c.title} type="button" className="text-left" onClick={() => setDetail(c)}>
            <Card className="h-full"><c.icon className={c.tone} /><p className="text-4xl font-bold">{c.count}</p><p className="text-sm text-gray-600">{c.title}</p></Card>
          </button>
        ))}
      </div>

      <h2 className="flex items-center gap-2 pt-2 text-lg font-bold"><Bell size={20} /> Alertas {list.length > 0 && <span className="rounded-full bg-gray-200 px-2 text-sm">{list.length}</span>}</h2>
      {!list.length && <Card className="text-gray-500">Nenhum alerta no momento.</Card>}
      {(allAlerts ? list : list.slice(0, 5)).map((a) => <AlertRow key={a.id} a={a} />)}
      {list.length > 5 && <Button kind="plain" className="w-full" onClick={() => setAllAlerts(!allAlerts)}>{allAlerts ? 'Mostrar menos' : `Ver todos (${list.length})`}</Button>}

      {detail && (
        <Sheet title={detail.title} onClose={() => setDetail(undefined)}>
          {!detail.lines.length && <p className="text-gray-500">Ninguém neste período.</p>}
          {detail.lines.map(([n, d], i) => <Card key={i} className="flex justify-between gap-3"><b>{n}</b><span className="text-right text-gray-500">{d}</span></Card>)}
        </Sheet>
      )}
    </Page>
  )
}

function AlertRow({ a }: { a: Alert }) {
  const to = a.group === 'missing' ? `/lancamentos?data=${a.date}` : `/equipe/${a.employeeId}`
  const Icon = a.level === 'info' ? Info : AlertTriangle
  return (
    <Link to={to} className="block">
      <Card className="flex gap-3">
        <Icon className={cx('mt-0.5 shrink-0', a.level === 'high' ? 'text-red-600' : a.level === 'warn' ? 'text-amber-500' : 'text-gray-400')} />
        <div><p className="font-semibold">{a.title}</p><p className="text-sm text-gray-500">{a.detail}</p></div>
      </Card>
    </Link>
  )
}
