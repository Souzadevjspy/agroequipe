import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { importBackup, exportBackup } from '../src/lib/backup'
import { db, openDb } from '../src/lib/db'
import { alerts, compensations, index, planned, stats } from '../src/lib/logic'
import { moveOff, repeatWeek, saveEmployee, saveMany, saveRecord, scheduleComp, setPlan, waiveComp, type EmployeeInput } from '../src/lib/repo'
import { buildReport, toCSV, toPDF, toXLSX } from '../src/lib/report'
import { DEFAULT_SETTINGS } from '../src/lib/types'

// "Hoje" = quarta-feira, 14/10/2026.
const TODAY = '2026-10-14'
const base: EmployeeInput = { full_name: 'João da Silva', nickname: 'João', photo: '', job_title: 'Vaqueiro', sector: 'Curral', hired_on: '2026-01-05', rest_days: [6, 0], rest_from: TODAY, notes: '', active: true }
let id = ''
let n = 0

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 10))
  openDb(`t${n++}`)
  id = await saveEmployee(base)
})

const rec = (date: string) => db.records.get(`${id}_${date}`)
const state = async () => ({ e: (await db.employees.get(id))!, records: await db.records.toArray(), recs: index(await db.records.toArray()), ov: index(await db.overrides.toArray()) })

describe('lançamentos', () => {
  it('não duplica o mesmo funcionário e data', async () => {
    await saveRecord({ employeeId: id, date: TODAY, status: 'worked' })
    await saveRecord({ employeeId: id, date: TODAY, status: 'absent', note: 'sem aviso' })
    expect(await db.records.count()).toBe(1)
    expect((await rec(TODAY))!.status).toBe('absent')
    expect((await db.history.toArray()).some((h) => h.summary.includes('Trabalhou → Faltou'))).toBe(true)
  })

  it('separa o previsto do realizado e converte trabalho em dia de folga', async () => {
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'worked' }) // sábado
    expect(await rec('2026-10-10')).toMatchObject({ status: 'worked_off', planned: 'off' })
  })

  it('recusa datas futuras e lote com erro não grava pela metade', async () => {
    await expect(saveRecord({ employeeId: id, date: '2026-10-15', status: 'worked' })).rejects.toThrow()
    await expect(saveMany([{ employeeId: id, date: TODAY, status: 'worked' }, { employeeId: 'x', date: TODAY, status: 'worked' }])).rejects.toThrow()
    expect(await db.records.count()).toBe(0)
  })

  it('mudar a folga habitual não reescreve o passado', async () => {
    await saveEmployee({ ...base, id, rest_days: [1, 2] })
    const { e, ov } = await state()
    expect(planned(e, '2026-10-10', ov)).toBe('off') // sábado antigo
    expect(planned(e, '2026-10-19', ov)).toBe('off') // nova segunda
    expect(planned(e, '2026-10-17', ov)).toBe('work')
  })
})

describe('folgas', () => {
  it('compensação: pendente → marcada → cumprida, e correção reabre', async () => {
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'worked_off' })
    const comps = async () => compensations(await db.records.toArray(), TODAY)[0].state
    expect(await comps()).toBe('unscheduled')
    await scheduleComp(`${id}_2026-10-10`, '2026-10-13')
    expect(await comps()).toBe('unconfirmed')
    let s = await state()
    expect(planned(s.e, '2026-10-13', s.ov)).toBe('off')
    await saveRecord({ employeeId: id, date: '2026-10-13', status: 'off' })
    expect(await comps()).toBe('done')
    await saveRecord({ employeeId: id, date: '2026-10-13', status: 'worked' })
    expect(await comps()).toBe('missed')
    // Corrigir o dia trabalhado remove o ajuste de escala criado por ele.
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'off' })
    s = await state()
    expect(planned(s.e, '2026-10-13', s.ov)).toBe('work')
    expect(compensations(s.records, TODAY)).toHaveLength(0)
  })

  it('folga fora da escala quita o crédito mais antigo', async () => {
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'worked_off' })
    await saveRecord({ employeeId: id, date: '2026-10-13', status: 'off' })
    expect(await rec('2026-10-10')).toMatchObject({ comp_date: '2026-10-13' })
    expect(compensations(await db.records.toArray(), TODAY)[0].state).toBe('done')
  })

  it('pode encerrar pendência por outro meio', async () => {
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'worked_off' })
    await waiveComp(`${id}_2026-10-10`, true, 'acertado')
    expect(compensations(await db.records.toArray(), TODAY)[0].state).toBe('waived')
  })

  it('troca de folga inverte as duas datas e pode ser desfeita', async () => {
    await expect(saveRecord({ employeeId: id, date: TODAY, status: 'swap' })).rejects.toThrow()
    await saveRecord({ employeeId: id, date: TODAY, status: 'swap', swapDate: '2026-10-17' })
    let s = await state()
    expect([planned(s.e, TODAY, s.ov), planned(s.e, '2026-10-17', s.ov)]).toEqual(['off', 'work'])
    expect(await rec(TODAY)).toMatchObject({ planned: 'work' })
    expect(stats(s.e, s.recs, s.ov, TODAY, TODAY, TODAY)).toMatchObject({ off: 1, swaps: 1, worked: 0 })
    await saveRecord({ employeeId: id, date: TODAY, status: 'worked' })
    s = await state()
    expect([planned(s.e, TODAY, s.ov), planned(s.e, '2026-10-17', s.ov)]).toEqual(['work', 'off'])
  })

  it('mover ou trabalhar no descanso compensatório não perde nem duplica a pendência', async () => {
    await saveRecord({ employeeId: id, date: '2026-10-10', status: 'worked_off', compDate: '2026-10-16' })
    await moveOff(id, '2026-10-16', '2026-10-20')
    expect(await rec('2026-10-10')).toMatchObject({ comp_date: '2026-10-20' })
    await setPlan(id, '2026-10-20', 'work')
    expect(await rec('2026-10-10')).toMatchObject({ comp_date: null })
    await scheduleComp(`${id}_2026-10-10`, '2026-10-13')
    await saveRecord({ employeeId: id, date: '2026-10-13', status: 'worked' })
    expect(compensations(await db.records.toArray(), TODAY).map((c) => c.state)).toEqual(['missed'])
  })

  it('programa, move e repete folgas', async () => {
    await setPlan(id, '2026-10-21', 'off', 3)
    await moveOff(id, '2026-10-17', '2026-10-16')
    let s = await state()
    expect(['2026-10-21', '2026-10-28', '2026-11-04', '2026-10-16', '2026-10-17'].map((d) => planned(s.e, d, s.ov))).toEqual(['off', 'off', 'off', 'off', 'work'])
    await repeatWeek([id], '2026-10-12', 1)
    s = await state()
    expect([planned(s.e, '2026-10-23', s.ov), planned(s.e, '2026-10-24', s.ov)]).toEqual(['off', 'work'])
  })
})

describe('folga livre', () => {
  it('o dia é escolhido no lançamento, sem acusar inconsistência', async () => {
    const free = await saveEmployee({ ...base, full_name: 'Ana', rest_days: [] })
    await saveRecord({ employeeId: free, date: '2026-10-07', status: 'off' })
    await saveRecord({ employeeId: free, date: '2026-10-09', status: 'off' })
    expect(await db.records.get(`${free}_2026-10-07`)).toMatchObject({ status: 'off', planned: 'off' })
    const e = (await db.employees.get(free))!
    const list = alerts([e], await db.records.toArray(), index(await db.overrides.toArray()), DEFAULT_SETTINGS, TODAY)
    expect(list.filter((a) => a.group === 'inconsistency' || a.id.startsWith('plan_'))).toEqual([])
  })

  it('trabalhar na folga gera pendência e a 3ª folga da semana a quita', async () => {
    const free = await saveEmployee({ ...base, full_name: 'Bia', rest_days: [] })
    await saveRecord({ employeeId: free, date: '2026-10-02', status: 'worked_off' })
    for (const d of ['05', '06']) await saveRecord({ employeeId: free, date: `2026-10-${d}`, status: 'off' })
    const state = async () => compensations(await db.records.toArray(), TODAY)[0].state
    expect(await state()).toBe('unscheduled')
    await saveRecord({ employeeId: free, date: '2026-10-08', status: 'off' })
    expect(await state()).toBe('done')
  })
})

describe('alertas e relatórios', () => {
  it('avisa sobre descanso insuficiente, pendências e dias sem lançamento', async () => {
    vi.setSystemTime(new Date(2026, 9, 1, 10))
    openDb(`a${n++}`)
    id = await saveEmployee(base)
    vi.setSystemTime(new Date(2026, 9, 14, 10))
    for (let d = 5; d <= 12; d++) await saveRecord({ employeeId: id, date: `2026-10-${String(d).padStart(2, '0')}`, status: 'worked' })
    const s = await state()
    const list = alerts([s.e], s.records, s.ov, DEFAULT_SETTINGS, TODAY)
    expect(list.map((a) => a.title).join('|')).toContain('8 dias seguidos')
    expect(list.filter((a) => a.group === 'comp')).toHaveLength(2)
    expect(list.some((a) => a.group === 'missing' && a.date === '2026-10-13')).toBe(true)
  })

  it('gera PDF, Excel e CSV, sem deixar texto virar fórmula', async () => {
    await saveRecord({ employeeId: id, date: TODAY, status: 'worked', note: '=HYPERLINK("x")' })
    const s = await state()
    const report = buildReport({ employees: [s.e], recs: s.recs, records: s.records, ov: s.ov, from: '2026-10-01', to: '2026-10-31', today: TODAY, farm: 'Boa Vista', single: false })
    expect(report.tables[0].rows[0].slice(0, 4)).toEqual(['João da Silva', 'Vaqueiro', 'Curral', 1])
    expect(toCSV(report)).toContain(`"'=HYPERLINK(""x"")"`)
    const { default: ExcelJS } = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await toXLSX(report))
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Resumo', 'Dia a dia', 'Folgas pendentes'])
    expect(new TextDecoder().decode((await toPDF(report)).slice(0, 5))).toBe('%PDF-')
  })

  it('backup restaura em um aparelho vazio', async () => {
    await saveRecord({ employeeId: id, date: TODAY, status: 'worked' })
    const json = await exportBackup()
    openDb(`b${n++}`)
    await importBackup(json)
    expect(await db.records.count()).toBe(1)
    expect(await db.employees.count()).toBe(1)
    await expect(importBackup('{}')).rejects.toThrow()
  })
})
