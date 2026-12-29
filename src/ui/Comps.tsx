import { useState } from 'react'
import { addDays, br } from '../lib/dates'
import { COMP_LABEL, compensations, isPending, shortName, type Comp } from '../lib/logic'
import { scheduleComp, waiveComp } from '../lib/repo'
import { Button, Card, Field, Sheet, useAction } from './components'
import { useStore } from './data'

/** Folgas compensatórias pendentes, com marcação de descanso. */
export function Comps({ employeeIds }: { employeeIds: Set<string> }) {
  const { records, employees, today } = useStore()
  const [open, setOpen] = useState<Comp>()
  const list = compensations(records, today).filter((c) => employeeIds.has(c.rec.employee_id) && (isPending(c) || c.state === 'waived'))
  const name = (id: string) => { const e = employees.find((x) => x.id === id); return e ? shortName(e) : '?' }
  if (!list.length) return <Card className="text-gray-500">Nenhuma folga compensatória pendente.</Card>
  return (
    <>
      {list.map((c) => (
        <button key={c.rec.id} type="button" className="block w-full text-left" onClick={() => setOpen(c)}>
          <Card className={isPending(c) ? 'border-l-4 border-orange-500' : 'opacity-60'}>
            <p className="font-bold">{name(c.rec.employee_id)} · trabalhou em {br(c.rec.date)}</p>
            <p className="text-sm text-gray-500">{COMP_LABEL[c.state]}{c.rec.comp_date ? `: ${br(c.rec.comp_date)}` : ''}</p>
          </Card>
        </button>
      ))}
      {open && <CompSheet comp={open} title={name(open.rec.employee_id)} onClose={() => setOpen(undefined)} />}
    </>
  )
}

function CompSheet({ comp: { rec, state }, title, onClose }: { comp: Comp; title: string; onClose: () => void }) {
  const [date, setDate] = useState(rec.comp_date ?? '')
  const [note, setNote] = useState('')
  const run = useAction()
  return (
    <Sheet title={title} onClose={onClose}>
      <p>Folga trabalhada em <b>{br(rec.date)}</b>.</p>
      {state === 'waived' ? (
        <Button kind="plain" className="w-full" onClick={async () => (await run(() => waiveComp(rec.id, false, ''), 'Pendência reaberta')) && onClose()}>Reabrir pendência</Button>
      ) : (
        <>
          <Field label="Dia do descanso"><input type="date" value={date} min={addDays(rec.date, 1)} onChange={(e) => setDate(e.target.value)} /></Field>
          <Button className="w-full" disabled={!date} onClick={async () => (await run(() => scheduleComp(rec.id, date), 'Descanso marcado')) && onClose()}>Marcar descanso</Button>
          <Field label="Ou resolva de outra forma" hint="Ex.: acertado com a contabilidade. O sistema não calcula pagamento.">
            <input value={note} placeholder="Explique aqui" onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button kind="plain" className="w-full" disabled={!note.trim()} onClick={async () => (await run(() => waiveComp(rec.id, true, note.trim()), 'Pendência encerrada')) && onClose()}>Encerrar pendência</Button>
        </>
      )}
    </Sheet>
  )
}
