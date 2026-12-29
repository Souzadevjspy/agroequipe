import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Employee } from '../lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Button({ kind = 'primary', className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'soft' | 'plain' | 'danger' }) {
  const style = {
    primary: 'bg-forest text-white shadow-card',
    soft: 'bg-emerald-100 text-emerald-900',
    plain: 'bg-white text-ink shadow-card',
    danger: 'bg-red-50 text-red-700',
  }[kind]
  return <button type="button" {...p} className={cx('flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 py-2 font-bold', style, className)} />
}

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) =>
  <div {...p} className={cx('rounded-3xl bg-white p-4 shadow-card', className)} />

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="block">
    <span className="mb-1 block text-sm font-semibold text-gray-600">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-sm text-gray-500">{hint}</span>}
  </label>
)

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex rounded-full bg-forest/[0.06] p-1">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={v === value}
          className={cx('min-h-10 flex-1 rounded-full px-2 text-sm font-bold', v === value ? 'bg-forest text-white shadow-sm' : 'text-forest/60')}>{label}</button>
      ))}
    </div>
  )
}

export const Stepper = ({ label, onPrev, onNext, nextDisabled }: { label: ReactNode; onPrev: () => void; onNext: () => void; nextDisabled?: boolean }) => (
  <div className="flex items-center gap-2">
    <Button kind="plain" onClick={onPrev} aria-label="Anterior" className="w-12 !px-0"><ChevronLeft /></Button>
    <div className="flex-1 text-center font-semibold first-letter:uppercase">{label}</div>
    <Button kind="plain" onClick={onNext} disabled={nextDisabled} aria-label="Próximo" className="w-12 !px-0"><ChevronRight /></Button>
  </div>
)

export const Avatar = ({ e, size = 'size-11' }: { e: Pick<Employee, 'photo' | 'full_name'>; size?: string }) =>
  e.photo ? <img src={e.photo} alt="" className={cx('shrink-0 rounded-full object-cover', size)} />
  : <span className={cx('grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-100 to-emerald-200 font-extrabold text-forest', size)}>
      {e.full_name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
    </span>

/** Painel que sobe de baixo, como nos aplicativos do iPhone. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])
  return createPortal(
    <div className="fade fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="sheet max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-canvas pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-canvas px-4 pb-3 pt-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid size-11 place-items-center rounded-full bg-white shadow-card"><X size={20} /></button>
        </div>
        <div className="space-y-3 px-4">{children}</div>
      </div>
    </div>, document.body)
}

const Toast = createContext<(msg: string, error?: boolean) => void>(() => {})
export const useToast = () => useContext(Toast)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; error?: boolean; id: number }>()
  useEffect(() => {
    if (!t) return
    const h = setTimeout(() => setT(undefined), t.error ? 6000 : 2500)
    return () => clearTimeout(h)
  }, [t])
  return (
    <Toast.Provider value={(msg, error) => setT({ msg, error, id: Date.now() })}>
      {children}
      {t && createPortal(
        <div role="status" key={t.id} className={cx('sheet fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-50 mx-auto max-w-md rounded-2xl px-4 py-3 text-center font-semibold text-white shadow-lg', t.error ? 'bg-red-700' : 'bg-forest')}>{t.msg}</div>,
        document.body)}
    </Toast.Provider>
  )
}

/** Executa uma gravação e mostra o resultado ou o erro. */
export function useAction() {
  const toast = useToast()
  return async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast(ok)
      return true
    } catch (e) {
      toast((e as Error).message || 'Não foi possível concluir.', true)
      return false
    }
  }
}
