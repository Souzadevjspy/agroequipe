import { useState } from 'react'
import { addDays, addMonths, br, endOfMonth, monthName, startOfMonth, startOfWeek } from '../lib/dates'
import { Field, Segmented, Stepper } from './components'

export type Filter = 'week' | 'month' | 'year' | 'custom'

export function usePeriod(today: string) {
  const [kind, setKind] = useState<Filter>('month')
  const [ref, setRef] = useState(today)
  const [custom, setCustom] = useState<[string, string]>([startOfMonth(today), today])
  const year = ref.slice(0, 4)
  const [from, to] = kind === 'week' ? [startOfWeek(ref), addDays(startOfWeek(ref), 6)]
    : kind === 'month' ? [startOfMonth(ref), endOfMonth(ref)]
    : kind === 'year' ? [`${year}-01-01`, `${year}-12-31`]
    : custom[0] <= custom[1] ? custom : [custom[1], custom[0]]
  const step = (n: number) => setRef(kind === 'week' ? addDays(ref, 7 * n) : addMonths(ref, kind === 'year' ? 12 * n : n))
  const label = kind === 'month' ? monthName(ref) : kind === 'year' ? year : `${br(from)} a ${br(to)}`

  const element = (
    <div className="space-y-2">
      <Segmented value={kind} onChange={setKind} options={[['week', 'Semana'], ['month', 'Mês'], ['year', 'Ano'], ['custom', 'Período']]} />
      {kind === 'custom' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="De"><input type="date" value={custom[0]} onChange={(e) => e.target.value && setCustom([e.target.value, custom[1]])} /></Field>
          <Field label="Até"><input type="date" value={custom[1]} onChange={(e) => e.target.value && setCustom([custom[0], e.target.value])} /></Field>
        </div>
      ) : <Stepper label={label} onPrev={() => step(-1)} onNext={() => step(1)} />}
    </div>
  )
  return { from, to, element }
}
