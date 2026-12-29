// Datas sempre como 'AAAA-MM-DD' no fuso do aparelho; a conta é feita ao meio-dia UTC.
const d = (iso: string) => new Date(iso + 'T12:00:00Z')
export const toISO = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
export const today = () => toISO(new Date())
export const addDays = (iso: string, n: number) => {
  const x = d(iso)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
export const weekday = (iso: string) => d(iso).getUTCDay()
/** Semana de segunda a domingo. */
export const startOfWeek = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7))
export const startOfMonth = (iso: string) => iso.slice(0, 8) + '01'
export const endOfMonth = (iso: string) => {
  const x = d(startOfMonth(iso))
  x.setUTCMonth(x.getUTCMonth() + 1)
  x.setUTCDate(0)
  return x.toISOString().slice(0, 10)
}
export const addMonths = (iso: string, n: number) => {
  const x = d(startOfMonth(iso))
  x.setUTCMonth(x.getUTCMonth() + n)
  return x.toISOString().slice(0, 10)
}
export const range = (from: string, to: string) => {
  const out: string[] = []
  for (let x = from; x <= to && out.length < 3700; x = addDays(x, 1)) out.push(x)
  return out
}
export const br = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '')
export const brShort = (iso: string) => br(iso).slice(0, 5)
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: 'UTC' }).format(d(iso))
export const longDate = (iso: string) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' })
export const monthName = (iso: string) => fmt(iso, { month: 'long', year: 'numeric' })
export type Period = 'day' | 'week' | 'month'
export const periodRange = (p: Period, ref: string): [string, string] =>
  p === 'day' ? [ref, ref] : p === 'week' ? [startOfWeek(ref), addDays(startOfWeek(ref), 6)] : [startOfMonth(ref), endOfMonth(ref)]
