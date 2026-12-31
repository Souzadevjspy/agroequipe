import { BarChart3, CalendarDays, ClipboardCheck, Home as HomeIcon, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db, openDb } from './lib/db'
import { onWrite, saveSettings } from './lib/repo'
import { DEFAULT_SETTINGS } from './lib/types'
import { supabase } from './lib/supabase'
import { pendingCount, syncNow } from './lib/sync'
import Calendar from './pages/Calendar'
import Daily from './pages/Daily'
import EmployeePage from './pages/Employee'
import Home from './pages/Home'
import Login from './pages/Login'
import Reports from './pages/Reports'
import SettingsPage from './pages/Settings'
import Team from './pages/Team'
import { InstallHint } from './ui/Install'
import { Button, Card, Field, ToastProvider, cx, useAction } from './ui/components'
import { DataProvider } from './ui/data'
import { SessionCtx, type Session } from './ui/session'

/** Guardado para abrir o app sem internet depois do primeiro acesso. */
interface Account { userId: string; orgId: string; email: string }
const ACCOUNT = 'agroequipe.account'
const cached = (): Account | null => JSON.parse(localStorage.getItem(ACCOUNT) ?? 'null')

const TABS = [
  ['/', 'Início', HomeIcon], ['/lancamentos', 'Lançamentos', ClipboardCheck], ['/calendario', 'Calendário', CalendarDays],
  ['/equipe', 'Equipe', Users], ['/relatorios', 'Relatórios', BarChart3],
] as const

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function Shell() {
  return (
    <HashRouter>
      <ScrollTop />
      <DataProvider>
        <InstallHint />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/lancamentos" element={<Daily />} />
          <Route path="/calendario" element={<Calendar />} />
          <Route path="/equipe" element={<Team />} />
          <Route path="/equipe/:id" element={<EmployeePage />} />
          <Route path="/relatorios" element={<Reports />} />
          <Route path="/ajustes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <nav className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          <div className="mx-auto grid max-w-lg grid-cols-5 rounded-[1.75rem] border border-forest/5 bg-white/95 px-1 shadow-[0_10px_40px_-10px_rgb(8_61_43/0.35)] backdrop-blur">
            {TABS.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('group flex min-h-[4.25rem] flex-col items-center justify-center gap-1 text-[10px] font-bold', isActive ? 'text-forest' : 'text-forest/45')}>
                {({ isActive }) => <><span className={cx('grid h-8 w-12 place-items-center rounded-full transition', isActive && 'bg-lime text-forest')}><Icon size={21} strokeWidth={isActive ? 2.4 : 2} /></span>{label}</>}
              </NavLink>
            ))}
          </div>
        </nav>
      </DataProvider>
    </HashRouter>
  )
}

function CreateFarm({ onDone, signOut }: { onDone: (name: string) => Promise<void>; signOut: () => void }) {
  const [name, setName] = useState('')
  const run = useAction()
  return (
    <main className="mx-auto max-w-sm space-y-3 p-6 pt-20">
      <Card className="space-y-3">
        <h1 className="text-xl font-bold">Qual o nome da propriedade?</h1>
        <Field label="Nome da fazenda"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Button className="w-full" disabled={!name.trim()} onClick={() => run(() => onDone(name.trim()))}>Continuar</Button>
      </Card>
      <Button kind="plain" className="w-full" onClick={signOut}>Sair</Button>
    </main>
  )
}

function Root() {
  const cloud = !!supabase
  const [account, setAccount] = useState<Account | null>(cached)
  const [auth, setAuth] = useState<'loading' | 'out' | 'nofarm' | 'in'>(cloud ? 'loading' : 'in')
  const [online, setOnline] = useState(navigator.onLine)
  const [pending, setPending] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState('')
  const running = useRef(false)
  const again = useRef(false)

  if (!cloud) openDb('local')
  else if (account) openDb(account.orgId, account.email)

  const enter = useCallback((a: Account) => {
    localStorage.setItem(ACCOUNT, JSON.stringify(a))
    openDb(a.orgId, a.email)
    setAccount(a)
    setAuth('in')
  }, [])

  useEffect(() => {
    if (!supabase) return
    const resolve = async (user?: { id: string; email?: string }) => {
      const known = cached()
      if (!user) {
        // Sem rede a sessão pode não renovar; quem já entrou continua usando o que está no aparelho.
        if (!navigator.onLine && known) return setAuth('in')
        return setAuth('out')
      }
      if (known?.userId === user.id) return enter(known)
      const { data, error } = await supabase!.from('org_members').select('org_id').eq('user_id', user.id).limit(1)
      if (error) return setAuth('out')
      if (!data.length) return setAuth('nofarm')
      enter({ userId: user.id, orgId: data[0].org_id, email: user.email ?? '' })
    }
    void supabase.auth.getSession().then(({ data }) => resolve(data.session?.user))
    const sub = supabase.auth.onAuthStateChange((event, session) => {
      // Fora do callback para não travar o cliente de autenticação.
      if (event === 'SIGNED_IN') setTimeout(() => void resolve(session?.user), 0)
      if (event === 'SIGNED_OUT') setAuth(navigator.onLine ? 'out' : 'in')
    })
    return () => sub.data.subscription.unsubscribe()
  }, [enter])

  const sync = useCallback(async () => {
    if (!db) return
    setPending(cloud ? await pendingCount() : 0)
    if (!supabase || !account || auth !== 'in' || !navigator.onLine) return
    if (running.current) { again.current = true; return }
    running.current = true
    setSyncing(true)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) { setAuth('out'); return }
      do { again.current = false; await syncNow(supabase, account.orgId) } while (again.current)
      setSyncError('')
    } catch (e) {
      setSyncError((e as Error).message)
    } finally {
      running.current = false
      setSyncing(false)
      setPending(await pendingCount())
    }
  }, [cloud, account, auth])

  useEffect(() => {
    onWrite(() => void sync())
    const net = () => { setOnline(navigator.onLine); void sync() }
    const visible = () => { if (!document.hidden) void sync() }
    addEventListener('online', net)
    addEventListener('offline', net)
    document.addEventListener('visibilitychange', visible)
    const timer = setInterval(() => void sync(), 30_000)
    void sync()
    // Pede ao navegador para não descartar os dados guardados.
    void navigator.storage?.persist?.()
    return () => {
      removeEventListener('online', net)
      removeEventListener('offline', net)
      document.removeEventListener('visibilitychange', visible)
      clearInterval(timer)
    }
  }, [sync])

  const signOut = useCallback(async () => {
    if (db && (await pendingCount())) {
      if (!confirm('Há alterações ainda não enviadas. Elas ficam guardadas neste aparelho até você entrar de novo nesta conta. Sair mesmo assim?')) return
    }
    localStorage.removeItem(ACCOUNT)
    await supabase?.auth.signOut({ scope: 'local' })
    setAccount(null)
    setAuth('out')
  }, [])

  const createFarm = async (name: string) => {
    const { data: orgId, error } = await supabase!.rpc('create_organization', { org_name: name })
    if (error) throw new Error(error.message)
    const { data } = await supabase!.auth.getUser()
    const a = { userId: data.user!.id, orgId: orgId as string, email: data.user!.email ?? '' }
    enter(a)
    await saveSettings({ ...DEFAULT_SETTINGS, farm_name: name })
  }

  const session: Session = { cloud, online, pending, syncing, syncError, sync: () => void sync(), signOut: () => void signOut() }
  if (auth === 'loading') return <div className="p-10 text-center text-gray-500">Carregando…</div>
  if (auth === 'out') return <Login />
  if (auth === 'nofarm') return <CreateFarm onDone={createFarm} signOut={() => void signOut()} />
  return <SessionCtx.Provider value={session}><Shell key={db.name} /></SessionCtx.Provider>
}

/** Aplica versões novas sozinho. Só espera enquanto há formulário aberto ou lançamentos a confirmar. */
function AutoUpdate() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => { if (navigator.onLine && !document.hidden) void registration.update().catch(() => {}) }
      check()
      // No iPhone o app volta do segundo plano sem recarregar, então confere de novo ao voltar.
      document.addEventListener('visibilitychange', check)
      setInterval(check, 15 * 60_000)
    },
  })
  useEffect(() => {
    if (!need) return
    const apply = () => {
      if (document.querySelector('[role="dialog"], [data-unsaved]')) return false
      void updateServiceWorker(true)
      return true
    }
    if (apply()) return
    const timer = setInterval(() => { if (apply()) clearInterval(timer) }, 1500)
    return () => clearInterval(timer)
  }, [need, updateServiceWorker])
  return null
}

export default function App() {
  return <ToastProvider><Root /><AutoUpdate /></ToastProvider>
}
