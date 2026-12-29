import { ArrowLeft, Cloud, CloudOff, CloudUpload, HardDrive, Settings as Gear } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { cx } from './components'
import { useSession } from './session'

function SyncBadge() {
  const s = useSession()
  const [Icon, text, tone, loud] = !s.cloud ? [HardDrive, 'Só neste aparelho', 'bg-white/10', false]
    : !s.online ? [CloudOff, s.pending ? `Offline · ${s.pending} a enviar` : 'Offline', 'bg-amber-300 text-amber-950', true]
    : s.pending ? [CloudUpload, `${s.pending} a enviar`, 'bg-amber-300 text-amber-950', true]
    : s.syncError ? [CloudOff, 'Falha ao sincronizar', 'bg-red-500', true]
    : [Cloud, s.syncing ? 'Sincronizando' : 'Salvo na nuvem', 'bg-white/10', false]
  return (
    <button type="button" onClick={s.sync} aria-label={text as string}
      className={cx('flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-semibold', loud ? 'px-3' : 'px-0', tone as string)}>
      <Icon size={18} />{loud ? text as string : null}
    </button>
  )
}

/** Curvas de plantio, como na logo. */
const Furrows = () => (
  <svg aria-hidden viewBox="0 0 400 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full text-lime opacity-[0.13]">
    <g fill="none" stroke="currentColor" strokeWidth="9">
      <path d="M-10 130C90 60 220 40 410 62" /><path d="M60 140C150 85 270 72 410 92" /><path d="M-10 92C80 34 200 8 410 24" />
    </g>
  </svg>
)

export function Page({ title, subtitle, back, hero, children }: { title: string; subtitle?: ReactNode; back?: boolean; hero?: ReactNode; children: ReactNode }) {
  const nav = useNavigate()
  return (
    <>
      <header className={cx('relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-forest to-emerald-700 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] text-white', hero ? 'pb-20' : 'pb-6')}>
        <Furrows />
        <div className="relative mx-auto flex max-w-lg items-center gap-2">
          {back && <button type="button" onClick={() => nav(-1)} aria-label="Voltar" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"><ArrowLeft size={20} /></button>}
          {hero && <img src="./brand/mark.png" alt="" className="h-11 w-14 shrink-0 rounded-2xl bg-[#fef8f1] object-contain p-1.5" />}
          <div className="min-w-0 flex-1">
            <h1 className={cx('truncate font-extrabold tracking-tight', hero ? 'text-xl' : 'text-[1.75rem] leading-9')}>{title}</h1>
            {subtitle && <p className="truncate text-sm text-white/70 first-letter:uppercase">{subtitle}</p>}
          </div>
          <SyncBadge />
          <Link to="/ajustes" aria-label="Ajustes" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"><Gear size={18} /></Link>
        </div>
      </header>
      <main className={cx('fade relative mx-auto max-w-lg space-y-4 px-4 pb-[calc(env(safe-area-inset-bottom)+7.5rem)]', hero ? '-mt-14' : 'pt-4')}>
        {hero}
        {children}
      </main>
    </>
  )
}
