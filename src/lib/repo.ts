// Todas as gravações passam por aqui: aparelho primeiro, sincronização depois.
import { author, db } from './db'
import { br, today } from './dates'
import { compensations, index, isFlexible, isPending, key, offsInWeek, planned, shortName } from './logic'
import { STATUS, type Employee, type Override, type Plan, type Settings, type Status } from './types'

const now = () => new Date().toISOString()
let notify = () => {}
export const onWrite = (fn: () => void) => { notify = fn }

async function tx<T>(fn: () => Promise<T>): Promise<T> {
  const out = await db.transaction('rw', [db.employees, db.records, db.overrides, db.settings, db.history], async () => await fn())
  notify()
  return out
}
const log = (summary: string, employee_id: string | null = null, date: string | null = null) =>
  db.history.put({ id: crypto.randomUUID(), employee_id, date, summary, author, updated_at: now(), dirty: 1 })

export interface EmployeeInput {
  id?: string
  full_name: string
  nickname: string
  photo: string
  job_title: string
  sector: string
  hired_on: string
  rest_days: number[]
  rest_from: string
  notes: string
  active: boolean
}

export const saveEmployee = (input: EmployeeInput) =>
  tx(async () => {
    const { rest_days, rest_from, id, ...data } = input
    if (!data.full_name.trim()) throw new Error('Informe o nome completo.')
    const old = id ? await db.employees.get(id) : undefined
    const days = [...rest_days].sort()
    let schedule = old?.schedule ?? [{ from: data.hired_on || today(), days }]
    const current = [...schedule].sort((a, b) => a.from.localeCompare(b.from)).at(-1)!
    if (old && current.days.join() !== days.join())
      schedule = [...schedule.filter((s) => s.from < rest_from), { from: rest_from, days }]
    const e: Employee = {
      ...data,
      full_name: data.full_name.trim(),
      id: old?.id ?? crypto.randomUUID(),
      schedule,
      created_on: old?.created_on ?? today(),
      deactivated_on: data.active ? null : (old?.deactivated_on ?? today()),
      updated_at: now(),
    }
    await db.employees.put({ ...e, dirty: 1 })
    const what = !old ? 'Cadastrou' : old.active && !e.active ? 'Desativou' : !old.active && e.active ? 'Reativou' : 'Editou'
    await log(`${what} ${e.full_name}`, e.id)
    return e.id
  })

async function setOverride(employee_id: string, date: string, kind: Override['kind'], reason: Override['reason'], source_id: string | null) {
  await db.overrides.put({ id: key(employee_id, date), employee_id, date, kind, reason, source_id, updated_at: now(), dirty: 1 })
}
async function clearOverridesFrom(source: string) {
  const mine = await db.overrides.where('employee_id').equals(source.split('_')[0]).filter((o) => o.source_id === source && o.kind !== 'none').toArray()
  for (const o of mine) await setOverride(o.employee_id, o.date, 'none', 'manual', null)
}

export interface RecordInput {
  employeeId: string
  date: string
  status: Status
  note?: string
  swapDate?: string | null
  compDate?: string | null
  compWaived?: boolean
}

async function writeRecord(input: RecordInput) {
  const { employeeId, date } = input
  if (date > today()) throw new Error('Não é possível lançar uma data futura. Use o Calendário para programar.')
  const e = await db.employees.get(employeeId)
  if (!e) throw new Error('Funcionário não encontrado.')
  const id = key(employeeId, date)
  const old = await db.records.get(id)
  const ov = index(await db.overrides.where('employee_id').equals(employeeId).toArray())
  const had = old && old.status !== 'none'
  // O previsto é "fotografado" no primeiro lançamento e não muda com edições da escala.
  let plan: Plan = had ? old.planned : planned(e, date, ov, id)
  let status = input.status
  const flexible = isFlexible(e, date)
  // Folga livre: o dia escolhido no lançamento É a folga prevista.
  if (flexible)
    plan = status === 'off' || status === 'worked_off' ? 'off' : status === 'swap' && had ? old.planned : planned(e, date, ov, id)
  // Trabalhar no próprio descanso compensatório não gera um segundo crédito: o primeiro continua pendente.
  const override = ov.get(id)
  if (override?.reason === 'compensation' && override.kind === 'off')
    plan = status === 'worked' || status === 'worked_off' ? 'work' : 'off'
  if (status === 'worked' && plan === 'off') status = 'worked_off'
  if (status === 'worked_off' && plan === 'work') status = 'worked'

  let swap_date: string | null = null
  if (status === 'swap') {
    swap_date = input.swapDate ?? old?.swap_date ?? null
    if (!swap_date || swap_date === date) throw new Error('Escolha a outra data da troca.')
    const other = await db.records.get(key(employeeId, swap_date))
    const unchanged = old?.status === 'swap' && old.swap_date === swap_date
    if (!unchanged && other && other.status !== 'none') throw new Error(`Já existe lançamento em ${br(swap_date)}. Corrija-o antes da troca.`)
  }
  let comp_date = status === 'worked_off' ? (input.compDate !== undefined ? input.compDate : (old?.comp_date ?? null)) : null
  if (comp_date && comp_date <= date) throw new Error('O descanso compensatório deve ser depois do dia trabalhado.')
  if (comp_date) {
    const clash = await db.records.where('employee_id').equals(employeeId)
      .filter((r) => r.id !== id && r.status === 'worked_off' && r.comp_date === comp_date).count()
    if (clash) throw new Error(`${br(comp_date)} já compensa outro dia.`)
  }

  await clearOverridesFrom(id)
  if (status === 'swap') {
    await setOverride(employeeId, swap_date!, plan, 'swap', id)
    await setOverride(employeeId, date, plan === 'off' ? 'work' : 'off', 'swap', id)
  }
  if (comp_date) await setOverride(employeeId, comp_date, 'off', 'compensation', id)

  await db.records.put({
    id, employee_id: employeeId, date, status, planned: plan, swap_date, comp_date,
    comp_waived: status === 'worked_off' ? (input.compWaived ?? old?.comp_waived ?? false) : false,
    note: input.note ?? old?.note ?? '', updated_at: now(), dirty: 1,
  })

  // Folga a mais (fora da escala, ou a 3ª da semana na folga livre) quita o crédito pendente mais antigo.
  const recs = await db.records.where('employee_id').equals(employeeId).toArray()
  if (status === 'off' && (flexible ? offsInWeek(index(recs), employeeId, date) > 2 : plan === 'work')) {
    const already = recs.some((r) => r.status === 'worked_off' && r.comp_date === date)
    const oldest = !already && compensations(recs, today()).find((c) => isPending(c) && c.state !== 'scheduled' && c.rec.date < date)
    if (oldest) {
      await clearOverridesFrom(oldest.rec.id)
      await db.records.update(oldest.rec.id, { comp_date: date, updated_at: now(), dirty: 1 })
      await log(`${shortName(e)}: folga de ${br(date)} compensa o dia ${br(oldest.rec.date)}`, employeeId, date)
    }
  }

  const before = had ? `${STATUS[old.status].label} → ` : ''
  await log(`${shortName(e)} em ${br(date)}: ${before}${STATUS[status].label}`, employeeId, date)
  return status
}

export const saveRecord = (input: RecordInput) => tx(() => writeRecord(input))
export const saveMany = (inputs: RecordInput[]) =>
  tx(async () => {
    for (const i of inputs) await writeRecord(i)
    return inputs.length
  })

export const waiveComp = (recordId: string, waived: boolean, note: string) =>
  tx(async () => {
    const r = await db.records.get(recordId)
    if (!r) return
    await db.records.update(recordId, { comp_waived: waived, note: note || r.note, updated_at: now(), dirty: 1 })
    await log(`Folga de ${br(r.date)} ${waived ? 'resolvida de outra forma' : 'reaberta'}${note ? `: ${note}` : ''}`, r.employee_id, r.date)
  })

export const scheduleComp = (recordId: string, compDate: string) =>
  tx(async () => {
    const r = await db.records.get(recordId)
    if (!r) return
    await writeRecord({ employeeId: r.employee_id, date: r.date, status: 'worked_off', compDate })
  })

const locked = async (employeeId: string, date: string) => {
  const o = await db.overrides.get(key(employeeId, date))
  return o && o.kind !== 'none' && o.reason !== 'manual' ? o : undefined
}
/** Ao trocar manualmente um dia que era descanso compensatório, o crédito volta a ficar sem data. */
async function releaseComp(employeeId: string, date: string) {
  const o = await locked(employeeId, date)
  if (o?.reason === 'compensation' && o.source_id) await db.records.update(o.source_id, { comp_date: null, updated_at: now(), dirty: 1 })
}

/** Programa folga/trabalho em uma data, opcionalmente repetindo por N semanas. */
export const setPlan = (employeeId: string, date: string, kind: Plan, weeks = 1) =>
  tx(async () => {
    const e = await db.employees.get(employeeId)
    if (!e) return
    for (let i = 0; i < weeks; i++) {
      const x = new Date(date + 'T12:00:00Z')
      x.setUTCDate(x.getUTCDate() + 7 * i)
      const day = x.toISOString().slice(0, 10)
      if (i === 0) await releaseComp(employeeId, day)
      else if (await locked(employeeId, day)) continue
      await setOverride(employeeId, day, kind, 'manual', null)
    }
    await log(`${shortName(e)}: programou ${kind === 'off' ? 'folga' : 'trabalho'} em ${br(date)}${weeks > 1 ? ` por ${weeks} semanas` : ''}`, employeeId, date)
  })

export const moveOff = (employeeId: string, from: string, to: string) =>
  tx(async () => {
    const e = await db.employees.get(employeeId)
    if (!e) return
    if (from === to) throw new Error('Escolha uma data diferente.')
    const comp = await locked(employeeId, from)
    const source = comp?.reason === 'compensation' && comp.source_id ? await db.records.get(comp.source_id) : undefined
    await setOverride(employeeId, from, 'work', 'manual', null)
    if (source) await writeRecord({ employeeId, date: source.date, status: 'worked_off', compDate: to })
    else await setOverride(employeeId, to, 'off', 'manual', null)
    await log(`${shortName(e)}: folga de ${br(from)} passou para ${br(to)}`, employeeId, to)
  })

/** Copia a escala planejada de uma semana para as próximas. */
export const repeatWeek = (employeeIds: string[], weekStart: string, weeks: number) =>
  tx(async () => {
    const ov = index(await db.overrides.toArray())
    const add = (iso: string, n: number) => {
      const x = new Date(iso + 'T12:00:00Z')
      x.setUTCDate(x.getUTCDate() + n)
      return x.toISOString().slice(0, 10)
    }
    for (const id of employeeIds) {
      const e = await db.employees.get(id)
      if (!e) continue
      for (let day = 0; day < 7; day++) {
        const from = add(weekStart, day)
        // Trocas e compensações são pontuais: não entram na repetição.
        const oneOff = ov.get(`${id}_${from}`)
        const kind = planned(e, from, ov, oneOff && oneOff.reason !== 'manual' ? (oneOff.source_id ?? undefined) : undefined)
        for (let w = 1; w <= weeks; w++) {
          const target = add(weekStart, day + 7 * w)
          if (!(await locked(id, target))) await setOverride(id, target, kind, 'manual', null)
        }
      }
    }
    await log(`Repetiu a escala da semana de ${br(weekStart)} por ${weeks} semana(s)`)
  })

export const saveSettings = (s: Settings) =>
  tx(async () => {
    await db.settings.put({ ...s, id: 'settings', updated_at: now(), dirty: 1 })
    await log('Alterou as configurações')
  })
