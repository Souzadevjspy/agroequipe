import { br, range, WEEKDAYS, weekday } from './dates'
import { compensations, COMP_LABEL, employed, isPending, key, planned, stats, type OvMap, type RecMap } from './logic'
import { STATUS, type Employee, type Rec } from './types'

export interface Table { title: string; head: string[]; rows: (string | number)[][] }
export interface Report { title: string; subtitle: string; filename: string; tables: Table[] }

export function buildReport(opts: {
  employees: Employee[]; recs: RecMap; records: Rec[]; ov: OvMap; from: string; to: string; today: string; farm: string; single: boolean
}): Report {
  const { employees, recs, records, ov, from, to, today, farm, single } = opts
  const dates = range(from, to)
  const people = employees.filter((e) => dates.some((d) => employed(e, d) || (recs.get(key(e.id, d))?.status ?? 'none') !== 'none'))
  const summary: Table = {
    title: 'Resumo',
    head: ['Funcionário', 'Função', 'Setor', 'Trabalhados', 'Folgas previstas', 'Folgas realizadas', 'Trab. na folga', 'Faltas', 'Justificadas', 'Trocas', 'Sem lançamento', 'Compensações pendentes (total)'],
    rows: people.map((e) => {
      const s = stats(e, recs, ov, from, to, today)
      return [e.full_name, e.job_title, e.sector, s.worked, s.plannedOff, s.off, s.workedOff, s.absent, s.justified, s.swaps, s.missing, s.pendingComp]
    }),
  }
  const detail: Table = {
    title: 'Dia a dia',
    head: ['Data', 'Dia', 'Funcionário', 'Previsto', 'Realizado', 'Descanso compensatório', 'Troca com', 'Observação'],
    rows: dates.filter((d) => d <= today).flatMap((d) => people.flatMap((e) => {
      const r = recs.get(key(e.id, d))
      const has = !!r && r.status !== 'none'
      if (!has && !employed(e, d)) return []
      const plan = has ? r.planned : planned(e, d, ov)
      return [[br(d), WEEKDAYS[weekday(d)], e.full_name, plan === 'off' ? 'Folga' : 'Trabalho', STATUS[has ? r.status : 'none'].label,
        br(r?.comp_date ?? ''), br(r?.swap_date ?? ''), r?.note ?? '']]
    })),
  }
  const ids = new Set(people.map((e) => e.id))
  const pending: Table = {
    title: 'Folgas pendentes',
    head: ['Funcionário', 'Trabalhou em', 'Situação', 'Data de descanso'],
    rows: compensations(records, today).filter((c) => ids.has(c.rec.employee_id) && isPending(c)).map((c) =>
      [people.find((e) => e.id === c.rec.employee_id)!.full_name, br(c.rec.date), COMP_LABEL[c.state], br(c.rec.comp_date ?? '')]),
  }
  const who = single ? people[0]?.full_name ?? 'Funcionário' : 'Equipe'
  return {
    title: `AgroEquipe — ${farm}`,
    subtitle: `Relatório: ${who} · ${br(from)} a ${br(to)} · emitido em ${br(today)}. Documento de conferência; não calcula pagamentos ou descontos.`,
    filename: `agroequipe_${who.normalize('NFD').replace(/[^\w]+/g, '-')}_${from}_${to}`,
    tables: [summary, detail, pending],
  }
}

/** CSV com ';' e BOM (abre direto no Excel em português). Neutraliza fórmulas digitadas em campos de texto. */
export function toCSV(r: Report) {
  const cell = (v: string | number) => {
    let s = String(v)
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '\uFEFF' + [[r.title], [r.subtitle], ...r.tables.flatMap((t) => [[], [t.title], t.head, ...t.rows])]
    .map((row) => row.map(cell).join(';')).join('\r\n')
}

export async function toXLSX(r: Report): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  for (const t of r.tables) {
    const ws = wb.addWorksheet(t.title, { pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0 }, views: [{ state: 'frozen', ySplit: 4 }] })
    ws.addRow([r.title]).font = { bold: true, size: 14 }
    ws.addRow([r.subtitle])
    ws.addRow([])
    const head = ws.addRow(t.head)
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } }
    head.alignment = { wrapText: true, vertical: 'middle' }
    t.rows.forEach((row) => ws.addRow(row))
    t.head.forEach((h, i) => {
      ws.getColumn(i + 1).width = Math.min(40, Math.max(12, ...t.rows.map((row) => String(row[i]).length + 2), h.length > 18 ? 16 : h.length + 2))
    })
  }
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>
}

export async function toPDF(r: Report): Promise<ArrayBuffer> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  doc.setFontSize(15).text(r.title, 10, 12)
  doc.setFontSize(9).text(r.subtitle, 10, 18)
  let y = 24
  for (const t of r.tables) {
    if (y > 180) { doc.addPage(); y = 12 }
    doc.setFontSize(12).text(t.title, 10, y)
    autoTable(doc, {
      head: [t.head], body: t.rows.length ? t.rows.map((row) => row.map(String)) : [['Nada a mostrar']],
      startY: y + 2, margin: { left: 10, right: 10 }, styles: { fontSize: 8, cellPadding: 1.5 }, headStyles: { fillColor: [4, 120, 87] },
    })
    y = (doc as any).lastAutoTable.finalY + 8
  }
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) doc.setPage(i).setFontSize(8).text(`Página ${i} de ${pages}`, 287, 205, { align: 'right' })
  return doc.output('arraybuffer')
}
