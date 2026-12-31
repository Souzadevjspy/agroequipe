import { FileText, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { br, longDate, WEEKDAYS } from '../lib/dates'
import { restDays, stats } from '../lib/logic'
import { STATUS } from '../lib/types'
import { Comps } from '../ui/Comps'
import { EmployeeForm } from '../ui/EmployeeForm'
import { Page } from '../ui/Page'
import { usePeriod } from '../ui/PeriodFilter'
import { RecordSheet } from '../ui/RecordSheet'
import { Avatar, Button, Card, cx } from '../ui/components'
import { useStore } from '../ui/data'

export default function EmployeePage() {
  const { id } = useParams()
  const { employees, records, recs, ov, today } = useStore()
  const nav = useNavigate()
  const period = usePeriod(today)
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState<string>()
  const e = employees.find((x) => x.id === id)
  if (!e) return <Page title="Equipe" back><Card>Funcionário não encontrado.</Card></Page>
  const s = stats(e, recs, ov, period.from, period.to, today)
  const history = records.filter((r) => r.employee_id === e.id && r.status !== 'none' && r.date >= period.from && r.date <= period.to).sort((a, b) => b.date.localeCompare(a.date))
  const totals: [string, number][] = [
    ['Dias trabalhados', s.worked], ['Folgas previstas', s.plannedOff], ['Folgas realizadas', s.off], ['Trabalhou na folga', s.workedOff],
    ['Compensações pendentes', s.pendingComp], ['Faltas', s.absent], ['Ausências justificadas', s.justified], ['Trocas de folga', s.swaps],
  ]
  return (
    <Page title={e.nickname || e.full_name.split(' ')[0]} back>
      <Card className="flex items-center gap-3">
        <Avatar e={e} size="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{e.full_name}{!e.active && <span className="ml-2 rounded-full bg-gray-200 px-2 text-xs">Inativo</span>}</p>
          <p className="text-sm text-gray-500">{[e.job_title, e.sector].filter(Boolean).join(' · ')}</p>
          <p className="text-sm text-gray-500">{e.hired_on && `Admissão ${br(e.hired_on)} · `}Folga: {restDays(e, today).map((d) => WEEKDAYS[d]).join(' e ') || 'escolhida na hora'}</p>
        </div>
      </Card>
      {e.notes && <Card className="whitespace-pre-wrap text-gray-600">{e.notes}</Card>}
      <div className="grid grid-cols-2 gap-2">
        <Button kind="plain" onClick={() => setEditing(true)}><Pencil size={18} /> Editar</Button>
        <Button kind="soft" onClick={() => nav(`/relatorios?f=${e.id}`)}><FileText size={18} /> Relatório</Button>
      </div>
      {period.element}
      <div className="grid grid-cols-2 gap-2">
        {totals.map(([label, n]) => <Card key={label} className="!p-3"><p className="text-3xl font-bold">{n}</p><p className="text-sm text-gray-600">{label}</p></Card>)}
      </div>
      <h2 className="text-lg font-bold">Folgas compensatórias</h2>
      <Comps employeeIds={new Set([e.id])} />
      <h2 className="text-lg font-bold">Histórico</h2>
      {!history.length && <Card className="text-gray-500">Sem lançamentos no período.</Card>}
      {history.map((r) => (
        <button key={r.id} type="button" className="block w-full text-left" onClick={() => setDate(r.date)}>
          <Card className="flex items-center gap-3 !p-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold first-letter:uppercase">{longDate(r.date)}</p>
              <p className="text-sm text-gray-500">{br(r.date)}{r.swap_date && ` · troca com ${br(r.swap_date)}`}{r.comp_date && ` · descanso ${br(r.comp_date)}`}{r.note && ` · ${r.note}`}</p>
            </div>
            <span className={cx('rounded-full px-3 py-1 text-sm font-semibold', STATUS[r.status].soft)}>{STATUS[r.status].label}</span>
          </Card>
        </button>
      ))}
      {editing && <EmployeeForm employee={e} onClose={() => setEditing(false)} />}
      {date && <RecordSheet employee={e} date={date} onClose={() => setDate(undefined)} />}
    </Page>
  )
}
