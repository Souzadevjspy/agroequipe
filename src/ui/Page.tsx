import { ArrowLeft, Cloud, CloudOff, CloudUpload, HardDrive, Settings as Gear } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { cx } from './components'
import { useSession } from './session'

function SyncBadge() {
  const s = useSession()
  const [Icon, text, tone] = !s.cloud ? [HardDrive, 'Neste aparelho', 'bg-white/15']
    : !s.online ? [CloudOff, s.pending ? `Offline · ${s.pending} a enviar` : 'Offline', 'bg-amber-400 text-amber-950']
    : s.pending ? [CloudUpload, `${s.pending} a enviar`, 'bg-amber-400 text-amber-950']
    : s.syncError ? [CloudOff, 'Falha ao sincronizar', 'bg-red-500']
    : [Cloud, s.syncing ? 'Sincronizando' : 'Salvo na nuvem', 'bg-white/15']
  return (
    <button type="button" onClick={s.sync} className={cx('flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold', tone as string)}>
      <Icon size={16} /> {text as string}
    </button>
  )
}

export function Page({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  const nav = useNavigate()
  return (
    <>
      <header className="sticky top-0 z-30 bg-emerald-700 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white shadow-sm">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          {back && <button type="button" onClick={() => nav(-1)} aria-label="Voltar" className="-ml-2 grid size-10 place-items-center"><ArrowLeft /></button>}
          {title === 'AgroEquipe' && <img src="./brand/mark.png" alt="" className="h-9 shrink-0 rounded-lg bg-[#fef8f1] p-1" />}
          <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{title}</h1>
          <SyncBadge />
          <Link to="/ajustes" aria-label="Ajustes" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15"><Gear size={20} /></Link>
        </div>
      </header>
      <main className="fade mx-auto max-w-lg space-y-4 p-4 pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">{children}</main>
    </>
  )
}
