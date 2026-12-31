import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../lib/db'
import { addDays, br, longDate, toISO } from '../lib/dates'
import { isFlexible, key, planned, shortName, sinceReset } from '../lib/logic'
import { saveRecord } from '../lib/repo'
import { STATUS, type Employee, type Status } from '../lib/types'
import { Button, Field, Sheet, cx, useAction } from './components'
import { useStore } from './data'

const OPTIONS: Status[] = ['worked', 'off', 'worked_off', 'absent', 'justified', 'swap', 'none']

export function RecordSheet({ employee: e, date, onClose }: { employee: Employee; date: string; onClose: () => void }) {
  const { recs, ov } = useStore()
  const rec = recs.get(key(e.id, date))
  const has = !!rec && rec.status !== 'none'
  const plan = has ? rec.planned : planned(e, date, ov, key(e.id, date))
  const [status, setStatus] = useState<Status>(rec?.status ?? 'none')
  const [note, setNote] = useState(rec?.note ?? '')
  const [swapDate, setSwapDate] = useState(rec?.swap_date ?? '')
  const [compDate, setCompDate] = useState(rec?.comp_date ?? '')
  const run = useAction()
  const history = useLiveQuery(async () =>
    sinceReset(await db.history.toArray()).filter((h) => h.employee_id === e.id && h.date === date)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [e.id, date])

  const flexible = isFlexible(e, date)
  const options = OPTIONS.filter((s) => flexible || ((s !== 'worked' || plan === 'work') && (s !== 'worked_off' || plan === 'off')))
  const save = async () => {
    if (await run(() => saveRecord({ employeeId: e.id, date, status, note, swapDate: swapDate || null, compDate: compDate || null }), 'Lançamento salvo')) onClose()
  }

  return (
    <Sheet title={shortName(e)} onClose={onClose}>
      <p className="first-letter:uppercase text-gray-600">{longDate(date)} · {flexible ? <b>folga livre</b> : <>previsto: <b>{plan === 'off' ? 'folga' : 'trabalho'}</b></>}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s}
            className={cx('min-h-14 rounded-2xl px-2 font-semibold', status === s ? `${STATUS[s].bg} ring-4 ring-gray-900/70` : STATUS[s].soft)}>
            {STATUS[s].label}
          </button>
        ))}
      </div>
      {status === 'worked_off' && (
        <Field label="Nova data de descanso (opcional)" hint="Sem data, fica na lista de folgas pendentes.">
          <input type="date" value={compDate} min={addDays(date, 1)} onChange={(x) => setCompDate(x.target.value)} />
        </Field>
      )}
      {status === 'swap' && (
        <Field label={plan === 'off' ? 'Trabalhou hoje e vai folgar em' : 'Folgou hoje e vai trabalhar em'}>
          <input type="date" value={swapDate} onChange={(x) => setSwapDate(x.target.value)} />
        </Field>
      )}
      <Field label="Observação">
        <textarea rows={2} value={note} onChange={(x) => setNote(x.target.value)} />
      </Field>
      <Button className="w-full" onClick={save}>Salvar</Button>
      {!!history?.length && (
        <div className="text-sm text-gray-500">
          <p className="font-semibold">Alterações deste dia</p>
          {history.map((h) => <p key={h.id}>{br(toISO(new Date(h.updated_at)))} {new Date(h.updated_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {h.summary} ({h.author})</p>)}
        </div>
      )}
    </Sheet>
  )
}
