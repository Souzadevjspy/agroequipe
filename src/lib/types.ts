export type Status = 'worked' | 'off' | 'worked_off' | 'absent' | 'justified' | 'swap' | 'none'
export type Plan = 'work' | 'off'

export interface Employee {
  id: string
  full_name: string
  nickname: string
  photo: string
  job_title: string
  sector: string
  hired_on: string
  /** Folgas habituais com vigência: mudar a escala não reescreve o passado. 0 = domingo. */
  schedule: { from: string; days: number[] }[]
  notes: string
  active: boolean
  deactivated_on: string | null
  created_on: string
  updated_at: string
}

/** O que realmente aconteceu. id = funcionário_data, por isso não há duplicidade. */
export interface Rec {
  id: string
  employee_id: string
  date: string
  status: Status
  planned: Plan
  swap_date: string | null
  comp_date: string | null
  comp_waived: boolean
  note: string
  updated_at: string
}

/** Alteração pontual da escala planejada. */
export interface Override {
  id: string
  employee_id: string
  date: string
  kind: Plan | 'none'
  reason: 'manual' | 'swap' | 'compensation'
  source_id: string | null
  updated_at: string
}

export interface Settings {
  id: string
  farm_name: string
  max_consecutive: number
  min_rest_week: number
  comp_deadline_days: number
  sunday_every_weeks: number
  missing_days: number
  updated_at: string
}

export interface HistoryEntry {
  id: string
  employee_id: string | null
  date: string | null
  summary: string
  author: string
  updated_at: string
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  farm_name: 'Minha propriedade',
  max_consecutive: 6,
  min_rest_week: 2,
  comp_deadline_days: 7,
  sunday_every_weeks: 7,
  missing_days: 7,
  updated_at: '1970-01-01T00:00:00.000Z',
}

export const STATUS: Record<Status, { label: string; short: string; bg: string; soft: string }> = {
  worked: { label: 'Trabalhou', short: 'T', bg: 'bg-emerald-600 text-white', soft: 'bg-emerald-100 text-emerald-900' },
  off: { label: 'Folgou', short: 'F', bg: 'bg-blue-600 text-white', soft: 'bg-blue-100 text-blue-900' },
  worked_off: { label: 'Trabalhou na folga', short: 'TF', bg: 'bg-orange-500 text-white', soft: 'bg-orange-100 text-orange-900' },
  absent: { label: 'Faltou', short: 'X', bg: 'bg-red-600 text-white', soft: 'bg-red-100 text-red-900' },
  justified: { label: 'Ausência justificada', short: 'J', bg: 'bg-purple-600 text-white', soft: 'bg-purple-100 text-purple-900' },
  swap: { label: 'Troca de folga', short: 'TR', bg: 'bg-yellow-400 text-yellow-950', soft: 'bg-yellow-100 text-yellow-900' },
  none: { label: 'Não informado', short: '–', bg: 'bg-gray-400 text-white', soft: 'bg-gray-100 text-gray-600' },
}
