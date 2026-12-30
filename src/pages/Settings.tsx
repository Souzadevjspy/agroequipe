import { useLiveQuery } from 'dexie-react-hooks'
import { LogOut, RefreshCw, Save, Upload } from 'lucide-react'
import { useState } from 'react'
import { exportBackup, importBackup } from '../lib/backup'
import { db } from '../lib/db'
import { br, toISO } from '../lib/dates'
import { sinceReset } from '../lib/logic'
import { saveSettings } from '../lib/repo'
import type { Settings } from '../lib/types'
import { FileReady } from '../ui/files'
import { InstallSteps } from '../ui/Install'
import { Page } from '../ui/Page'
import { Button, Card, Field, useAction } from '../ui/components'
import { useStore } from '../ui/data'
import { useSession } from '../ui/session'

const RULES: [keyof Settings, string, number, number][] = [
  ['max_consecutive', 'Máximo de dias seguidos trabalhando', 1, 30],
  ['min_rest_week', 'Descansos mínimos por semana', 0, 7],
  ['comp_deadline_days', 'Prazo para compensar uma folga (dias)', 1, 90],
  ['sunday_every_weeks', 'Avisar após quantos domingos seguidos trabalhados (0 desliga)', 0, 20],
  ['missing_days', 'Avisar dias sem lançamento dos últimos (dias)', 0, 60],
]

export default function SettingsPage() {
  const { settings } = useStore()
  const session = useSession()
  const run = useAction()
  const [form, setForm] = useState(settings)
  const [backup, setBackup] = useState<File>()
  const history = useLiveQuery(async () => sinceReset(await db.history.orderBy('updated_at').reverse().toArray()).slice(0, 50), [db.name])

  const makeBackup = () => run(async () => setBackup(new File([await exportBackup()], `agroequipe_backup_${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })))

  return (
    <Page title="Ajustes" back>
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">Propriedade e regras</h2>
        <Field label="Nome da propriedade"><input value={form.farm_name} onChange={(e) => setForm({ ...form, farm_name: e.target.value })} /></Field>
        {RULES.map(([k, label, min, max]) => (
          <Field key={k} label={label}>
            <input type="number" inputMode="numeric" min={min} max={max} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Math.max(min, Math.min(max, Math.round(Number(e.target.value)))) })} />
          </Field>
        ))}
        <p className="text-sm text-gray-500">Confirme estes limites com a contabilidade conforme o contrato e a convenção coletiva da propriedade. Os avisos não substituem orientação trabalhista.</p>
        <Button className="w-full" onClick={() => run(() => saveSettings({ ...form, farm_name: form.farm_name.trim() || settings.farm_name }), 'Ajustes salvos')}><Save size={20} /> Salvar</Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">Dados e backup</h2>
        {!session.cloud && <p className="rounded-2xl bg-amber-100 p-3 text-amber-900">Os dados estão <b>somente neste aparelho</b>. Faça backup toda semana: apagar os dados do Safari ou perder o celular apaga tudo.</p>}
        {session.cloud && <p className="text-gray-600">{session.pending ? `${session.pending} alteração(ões) aguardando envio.` : 'Tudo enviado para a nuvem.'} {session.syncError && <span className="text-red-700">{session.syncError}</span>}</p>}
        {session.cloud && <Button kind="soft" className="w-full" onClick={session.sync}><RefreshCw size={20} /> Sincronizar agora</Button>}
        <Button kind="plain" className="w-full" onClick={makeBackup}><Save size={20} /> Gerar backup</Button>
        {backup && <FileReady file={backup} />}
        <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-gray-300 font-semibold">
          <Upload size={20} /> Restaurar backup
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void run(async () => { await importBackup(await f.text()); session.sync() }, 'Backup restaurado')
          }} />
        </label>
      </Card>

      <Card className="space-y-2"><h2 className="text-lg font-bold">Instalar no iPhone</h2><InstallSteps /></Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-bold">Histórico de alterações</h2>
        {!history?.length && <p className="text-gray-500">Nada ainda.</p>}
        {history?.map((h) => <p key={h.id} className="border-b border-gray-100 pb-1 text-sm"><span className="text-gray-500">{br(toISO(new Date(h.updated_at)))} {new Date(h.updated_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · </span>{h.summary}</p>)}
      </Card>

      {session.cloud && <Button kind="danger" className="w-full" onClick={session.signOut}><LogOut size={20} /> Sair da conta</Button>}
    </Page>
  )
}
