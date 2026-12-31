import { Camera } from 'lucide-react'
import { useState } from 'react'
import { br } from '../lib/dates'
import { WEEKDAYS } from '../lib/dates'
import { restDays } from '../lib/logic'
import { saveEmployee, type EmployeeInput } from '../lib/repo'
import type { Employee } from '../lib/types'
import { Avatar, Button, Field, Segmented, Sheet, cx, useAction } from './components'
import { useStore } from './data'

/** Reduz a foto para 256 px: ocupa pouco e sincroniza mesmo com internet fraca. */
async function shrink(file: File) {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  await img.decode()
  const side = Math.min(img.width, img.height)
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 })
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256)
  URL.revokeObjectURL(url)
  return canvas.toDataURL('image/jpeg', 0.75)
}

export function EmployeeForm({ employee: e, onClose }: { employee?: Employee; onClose: () => void }) {
  const { today, sectors } = useStore()
  const run = useAction()
  const [f, setF] = useState<EmployeeInput>({
    id: e?.id, full_name: e?.full_name ?? '', nickname: e?.nickname ?? '', photo: e?.photo ?? '', job_title: e?.job_title ?? '',
    sector: e?.sector ?? '', hired_on: e?.hired_on ?? '', rest_days: e ? restDays(e, '9999-12-31') : [],
    rest_from: today, notes: e?.notes ?? '', active: e?.active ?? true,
  })
  const set = <K extends keyof EmployeeInput>(k: K, v: EmployeeInput[K]) => setF((p) => ({ ...p, [k]: v }))
  const [fixed, setFixed] = useState(f.rest_days.length > 0)
  const restChanged = e && restDays(e, '9999-12-31').join() !== [...f.rest_days].sort().join()

  return (
    <Sheet title={e ? 'Editar cadastro' : 'Novo funcionário'} onClose={onClose}>
      <label className="flex items-center gap-3">
        <Avatar e={f} size="size-20 text-2xl" />
        <span className="flex min-h-12 items-center gap-2 rounded-2xl border border-gray-300 bg-white px-4 font-semibold"><Camera size={20} /> Foto (opcional)</span>
        <input type="file" accept="image/*" className="sr-only" onChange={(x) => { const file = x.target.files?.[0]; if (file) void run(async () => set('photo', await shrink(file))) }} />
      </label>
      <Field label="Nome completo"><input value={f.full_name} autoComplete="off" onChange={(x) => set('full_name', x.target.value)} /></Field>
      <Field label="Apelido"><input value={f.nickname} autoComplete="off" onChange={(x) => set('nickname', x.target.value)} /></Field>
      <Field label="Função"><input value={f.job_title} onChange={(x) => set('job_title', x.target.value)} /></Field>
      <Field label="Setor">
        <input value={f.sector} list="sectors" onChange={(x) => set('sector', x.target.value)} />
        <datalist id="sectors">{sectors.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <Field label="Data de admissão"><input type="date" value={f.hired_on} onChange={(x) => set('hired_on', x.target.value)} /></Field>
      <div>
        <p className="mb-1 text-sm font-semibold text-gray-600">Folga</p>
        <Segmented value={fixed ? 'fixed' : 'free'} onChange={(v) => { setFixed(v === 'fixed'); if (v === 'free') set('rest_days', []) }}
          options={[['free', 'Escolhida na hora'], ['fixed', 'Dias fixos']]} />
        {!fixed && <p className="mt-1 text-sm text-gray-500">Sem dia certo: marque “Folgou” no dia em que acontecer. O sistema conta 2 por semana.</p>}
      </div>
      {fixed && (
      <Field label="Dias de folga de cada semana" hint={f.rest_days.length === 2 ? 'Escala 5x2.' : 'Atenção: na escala 5x2 são dois dias.'}>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const on = f.rest_days.includes(d)
            return <button key={d} type="button" aria-pressed={on} onClick={(x) => { x.preventDefault(); set('rest_days', on ? f.rest_days.filter((v) => v !== d) : [...f.rest_days, d]) }}
              className={cx('min-h-12 rounded-xl text-sm font-bold', on ? 'bg-blue-600 text-white' : 'border border-gray-300 bg-white')}>{WEEKDAYS[d]}</button>
          })}
        </div>
      </Field>
      )}
      {restChanged && <Field label="Nova folga vale a partir de" hint={`Antes de ${br(f.rest_from)} continua a folga antiga.`}><input type="date" value={f.rest_from} onChange={(x) => set('rest_from', x.target.value || today)} /></Field>}
      <Field label="Observações"><textarea rows={3} value={f.notes} onChange={(x) => set('notes', x.target.value)} /></Field>
      {e && (
        <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-white px-4">
          <input type="checkbox" checked={f.active} onChange={(x) => set('active', x.target.checked)} />
          <span><b>Funcionário ativo</b><br /><span className="text-sm text-gray-500">Desativar não apaga o histórico.</span></span>
        </label>
      )}
      <Button className="w-full" onClick={async () => (await run(() => saveEmployee(f), 'Cadastro salvo')) && onClose()}>Salvar</Button>
    </Sheet>
  )
}
