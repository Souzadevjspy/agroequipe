import { addDays, br, range, startOfWeek, weekday } from './dates'
import type { Employee, Override, Plan, Rec, Settings, Status } from './types'

export const key = (employeeId: string, date: string) => `${employeeId}_${date}`
export type RecMap = Map<string, Rec>
export type OvMap = Map<string, Override>
export const index = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))
export const shortName = (e: Employee) => e.nickname || e.full_name.split(' ')[0]

export const employed = (e: Employee, date: string) =>
  (!e.hired_on || date >= e.hired_on) && (e.active || (!!e.deactivated_on && date < e.deactivated_on))

export function restDays(e: Employee, date: string): number[] {
  const sorted = [...e.schedule].sort((a, b) => a.from.localeCompare(b.from))
  return ([...sorted].reverse().find((s) => s.from <= date) ?? sorted[0])?.days ?? []
}

/** Folga livre: sem dia fixo, o dia é escolhido na hora do lançamento (5x2 = 2 por semana). */
export const isFlexible = (e: Employee, date: string) => restDays(e, date).length === 0

/** Quantas folgas já foram lançadas na semana (segunda a domingo) da data. */
export const offsInWeek = (recs: RecMap, employeeId: string, date: string) => {
  const start = startOfWeek(date)
  return range(start, addDays(start, 6)).filter((d) => rested(recs.get(key(employeeId, d)))).length
}

/** Escala planejada. `ignoreSource` descarta ajustes criados pelo próprio lançamento em edição. */
export function planned(e: Employee, date: string, ov: OvMap, ignoreSource?: string): Plan {
  const o = ov.get(key(e.id, date))
  if (o && o.kind !== 'none' && !(ignoreSource && o.source_id === ignoreSource)) return o.kind
  return restDays(e, date).includes(weekday(date)) ? 'off' : 'work'
}

export const statusOf = (recs: RecMap, employeeId: string, date: string): Status =>
  recs.get(key(employeeId, date))?.status ?? 'none'
export const cameToWork = (r?: Rec) =>
  !!r && (r.status === 'worked' || r.status === 'worked_off' || (r.status === 'swap' && r.planned === 'off'))
export const rested = (r?: Rec) => !!r && (r.status === 'off' || (r.status === 'swap' && r.planned === 'work'))

export type CompState = 'unscheduled' | 'scheduled' | 'unconfirmed' | 'missed' | 'done' | 'waived'
export interface Comp { rec: Rec; state: CompState }

/** Cada dia trabalhado na folga gera um crédito de descanso até ser cumprido ou dispensado. */
export function compensations(recs: Rec[], today: string): Comp[] {
  const map = index(recs)
  return recs
    .filter((r) => r.status === 'worked_off')
    .map((rec) => {
      let state: CompState = 'unscheduled'
      if (rec.comp_waived) state = 'waived'
      else if (rec.comp_date) {
        const t = map.get(key(rec.employee_id, rec.comp_date))
        if (rested(t)) state = 'done'
        else if (t && t.status !== 'none') state = 'missed'
        else state = rec.comp_date >= today ? 'scheduled' : 'unconfirmed'
      }
      return { rec, state }
    })
    .sort((a, b) => a.rec.date.localeCompare(b.rec.date))
}
export const isPending = (c: Comp) => c.state !== 'done' && c.state !== 'waived'
export const COMP_LABEL: Record<CompState, string> = {
  unscheduled: 'Sem data de descanso',
  scheduled: 'Descanso marcado',
  unconfirmed: 'Falta confirmar o descanso',
  missed: 'Não descansou na data marcada',
  done: 'Compensada',
  waived: 'Resolvida de outra forma',
}

export interface Stats {
  worked: number; plannedOff: number; off: number; workedOff: number; absent: number
  justified: number; swaps: number; pendingComp: number; missing: number
}

export function stats(e: Employee, recs: RecMap, ov: OvMap, from: string, to: string, today: string): Stats {
  const s: Stats = { worked: 0, plannedOff: 0, off: 0, workedOff: 0, absent: 0, justified: 0, swaps: 0, pendingComp: 0, missing: 0 }
  let flexibleDays = 0
  for (const date of range(from, to)) {
    const r = recs.get(key(e.id, date))
    const has = !!r && r.status !== 'none'
    if (!has && !employed(e, date)) continue
    if (isFlexible(e, date)) flexibleDays++
    else if ((has ? r.planned : planned(e, date, ov)) === 'off') s.plannedOff++
    if (!has) {
      if (date <= today && date >= trackingStart(e)) s.missing++
      continue
    }
    if (cameToWork(r)) s.worked++
    if (rested(r)) s.off++
    if (r.status === 'worked_off') s.workedOff++
    if (r.status === 'absent') s.absent++
    if (r.status === 'justified') s.justified++
    if (r.status === 'swap') s.swaps++
  }
  s.plannedOff += Math.floor((flexibleDays * 2) / 7)
  s.pendingComp = compensations([...recs.values()].filter((r) => r.employee_id === e.id), today).filter(isPending).length
  return s
}

/** Dias anteriores ao cadastro não contam como "sem lançamento". */
export const trackingStart = (e: Employee) => (e.hired_on > e.created_on ? e.hired_on : e.created_on)

export const missingOn = (employees: Employee[], recs: RecMap, date: string) =>
  employees.filter((e) => employed(e, date) && date >= trackingStart(e) && statusOf(recs, e.id, date) === 'none')

/** Depois de um "começar do zero" (entrada reset-*), as linhas anteriores não aparecem mais. */
export function sinceReset<T extends { id: string; updated_at: string }>(rows: T[]): T[] {
  const cut = rows.filter((r) => r.id.startsWith('reset-')).map((r) => r.updated_at).sort().at(-1)
  return cut ? rows.filter((r) => r.updated_at >= cut) : rows
}

export interface Alert {
  id: string
  level: 'high' | 'warn' | 'info'
  group: 'comp' | 'rest' | 'worked_off' | 'missing' | 'inconsistency'
  title: string
  detail: string
  employeeId?: string
  date?: string
}

export function alerts(employees: Employee[], recList: Rec[], ov: OvMap, cfg: Settings, today: string): Alert[] {
  const out: Alert[] = []
  const recs = index(recList)
  const active = employees.filter((e) => e.active)
  const byId = index(employees)

  for (const { rec, state } of compensations(recList, today)) {
    const e = byId.get(rec.employee_id)
    if (!e || state === 'done' || state === 'waived') continue
    const overdue = addDays(rec.date, cfg.comp_deadline_days) < today && state !== 'scheduled'
    out.push({
      id: `comp_${rec.id}`, group: 'comp', level: overdue ? 'high' : 'warn', employeeId: e.id, date: rec.date,
      title: `${shortName(e)}: folga pendente de ${br(rec.date)}`,
      detail: COMP_LABEL[state] + (rec.comp_date ? ` (${br(rec.comp_date)})` : '') + (overdue ? ' · prazo vencido' : ''),
    })
  }

  for (const e of active) {
    const name = shortName(e)
    const mine = (date: string) => recs.get(key(e.id, date))

    // Sequência real de dias trabalhados (últimos 30 dias).
    let streak = 0, worst = 0, worstEnd = ''
    for (const date of range(addDays(today, -30 - cfg.max_consecutive), today)) {
      streak = cameToWork(mine(date)) ? streak + 1 : 0
      if (streak > worst && date >= addDays(today, -30)) [worst, worstEnd] = [streak, date]
    }
    if (worst > cfg.max_consecutive)
      out.push({ id: `streak_${e.id}`, group: 'rest', level: 'high', employeeId: e.id, date: worstEnd,
        title: `${name}: ${worst} dias seguidos sem descanso`, detail: `Até ${br(worstEnd)}. Limite configurado: ${cfg.max_consecutive}.` })

    // Sequência planejada nas próximas duas semanas, somada ao que já aconteceu.
    let ahead = 0
    for (let date = addDays(today, -1); cameToWork(mine(date)); date = addDays(date, -1)) ahead++
    // Com folga livre não há previsão: só vale o que foi lançado.
    for (const date of isFlexible(e, today) ? [] : range(today, addDays(today, 14))) {
      const r = mine(date)
      const works = r && r.status !== 'none' ? cameToWork(r) : planned(e, date, ov) === 'work'
      ahead = works ? ahead + 1 : 0
      if (ahead > cfg.max_consecutive) {
        out.push({ id: `plan_${e.id}`, group: 'rest', level: 'warn', employeeId: e.id, date,
          title: `${name}: escala prevê trabalho demais`, detail: `Em ${br(date)} passaria de ${cfg.max_consecutive} dias seguidos.` })
        break
      }
    }

    // Semanas completas já lançadas com menos descanso que o mínimo.
    for (let w = 1; w <= 4; w++) {
      const start = addDays(startOfWeek(today), -7 * w)
      const week = range(start, addDays(start, 6)).map(mine)
      if (week.some((r) => !r || r.status === 'none')) continue
      const rests = week.filter((r) => !cameToWork(r)).length
      if (rests < cfg.min_rest_week)
        out.push({ id: `week_${e.id}_${start}`, group: 'rest', level: 'warn', employeeId: e.id, date: start,
          title: `${name}: descanso insuficiente na semana`, detail: `Semana de ${br(start)}: ${rests} de ${cfg.min_rest_week} descansos.` })
    }

    if (cfg.sunday_every_weeks > 0) {
      const lastSunday = addDays(today, -weekday(today))
      const sundays = Array.from({ length: cfg.sunday_every_weeks }, (_, i) => mine(addDays(lastSunday, -7 * i)))
      if (sundays.every(cameToWork))
        out.push({ id: `sun_${e.id}`, group: 'rest', level: 'warn', employeeId: e.id, date: lastSunday,
          title: `${name}: sem domingo de folga`, detail: `${cfg.sunday_every_weeks} domingos seguidos trabalhados.` })
    }

    const n = restDays(e, today).length
    if (n > 0 && n !== 7 - 5)
      out.push({ id: `scale_${e.id}`, group: 'inconsistency', level: 'info', employeeId: e.id,
        title: `${name}: escala não é 5x2`, detail: `${n} folga(s) habitual(is) por semana no cadastro.` })
  }

  const credited = new Set(recList.filter((r) => r.status === 'worked_off' && r.comp_date).map((r) => key(r.employee_id, r.comp_date!)))
  for (const r of recList) {
    const e = byId.get(r.employee_id)
    if (!e || r.date < addDays(today, -30)) continue
    if (r.status === 'worked_off')
      out.push({ id: `wo_${r.id}`, group: 'worked_off', level: 'info', employeeId: e.id, date: r.date,
        title: `${shortName(e)} trabalhou na folga`, detail: br(r.date) })
    const problem =
      r.status === 'off' && r.planned === 'work' && !credited.has(r.id) ? 'Folgou em dia previsto de trabalho, sem troca ou compensação.'
      : r.status === 'worked_off' && r.planned === 'work' ? 'Marcado "trabalhou na folga" em dia que era de trabalho.'
      : e.hired_on && r.date < e.hired_on && r.status !== 'none' ? 'Lançamento anterior à admissão.'
      : ''
    if (problem)
      out.push({ id: `inc_${r.id}`, group: 'inconsistency', level: 'warn', employeeId: e.id, date: r.date,
        title: `${shortName(e)}: conferir ${br(r.date)}`, detail: problem })
  }

  for (const date of range(addDays(today, -cfg.missing_days), addDays(today, -1))) {
    const miss = missingOn(active, recs, date)
    if (miss.length)
      out.push({ id: `miss_${date}`, group: 'missing', level: 'warn', date,
        title: `${br(date)} sem lançamento`, detail: miss.map(shortName).join(', ') })
  }

  const order = { high: 0, warn: 1, info: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level] || (b.date ?? '').localeCompare(a.date ?? ''))
}
