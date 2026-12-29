import { FileSpreadsheet, FileText, Table2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { buildReport, toCSV, toPDF, toXLSX } from '../lib/report'
import { FileReady } from '../ui/files'
import { Page } from '../ui/Page'
import { usePeriod } from '../ui/PeriodFilter'
import { Button, Card, Field, useAction } from '../ui/components'
import { useStore } from '../ui/data'

const FORMATS = [
  ['pdf', 'PDF', FileText, 'application/pdf'],
  ['xlsx', 'Excel', FileSpreadsheet, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['csv', 'CSV', Table2, 'text/csv'],
] as const

export default function Reports() {
  const { employees, records, recs, ov, settings, today } = useStore()
  const [params, setParams] = useSearchParams()
  const who = params.get('f') ?? ''
  const period = usePeriod(today)
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const run = useAction()
  const report = buildReport({
    employees: who ? employees.filter((e) => e.id === who) : employees,
    recs, records: who ? records.filter((r) => r.employee_id === who) : records, ov,
    from: period.from, to: period.to, today, farm: settings.farm_name, single: !!who,
  })
  useEffect(() => { setFile(undefined) }, [who, period.from, period.to, records])

  const generate = async (ext: (typeof FORMATS)[number][0], mime: string) => {
    setBusy(true)
    await run(async () => {
      const body = ext === 'pdf' ? await toPDF(report) : ext === 'xlsx' ? await toXLSX(report) : toCSV(report)
      setFile(new File([body], `${report.filename}.${ext}`, { type: mime }))
    })
    setBusy(false)
  }
  const [summary] = report.tables

  return (
    <Page title="Relatórios" subtitle="Para conferência e contabilidade">
      <Field label="De quem">
        <select value={who} onChange={(e) => setParams(e.target.value ? { f: e.target.value } : {}, { replace: true })}>
          <option value="">Toda a equipe</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.active ? '' : ' (inativo)'}</option>)}
        </select>
      </Field>
      {period.element}
      <div className="grid grid-cols-3 gap-2">
        {FORMATS.map(([ext, label, Icon, mime]) => (
          <Button key={ext} kind="plain" className="min-h-24 flex-col [&>svg]:size-7 [&>svg]:text-emerald-600" disabled={busy || !summary.rows.length} onClick={() => generate(ext, mime)}><Icon />{label}</Button>
        ))}
      </div>
      {file && <FileReady file={file} />}
      <h2 className="text-lg font-bold">Conferência</h2>
      {!summary.rows.length && <Card className="text-gray-500">Nenhum dado no período.</Card>}
      {summary.rows.map((r, i) => (
        <Card key={i}>
          <p className="font-bold">{r[0]}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
            {summary.head.slice(3).map((h, j) => <div key={h} className="flex justify-between border-b border-gray-100 py-1"><dt className="text-gray-500">{h.replace(' (total)', '')}</dt><dd className="font-bold">{r[j + 3]}</dd></div>)}
          </dl>
        </Card>
      ))}
    </Page>
  )
}
