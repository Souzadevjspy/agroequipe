import { Sprout } from 'lucide-react'
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Card, Field, Segmented, useAction, useToast } from '../ui/components'

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const run = useAction()
  const toast = useToast()
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    await run(async () => {
      const auth = supabase!.auth
      const { data, error } = mode === 'in' ? await auth.signInWithPassword({ email, password }) : await auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
      if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message)
      if (mode === 'up' && !data.session) toast('Confira seu e-mail para confirmar a conta.')
    })
    setBusy(false)
  }
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6 pt-[calc(env(safe-area-inset-top)+3rem)]">
      <div className="text-center">
        <span className="mx-auto grid size-20 place-items-center rounded-3xl bg-emerald-700 text-white"><Sprout size={44} /></span>
        <h1 className="mt-3 text-3xl font-bold">AgroEquipe</h1>
        <p className="text-gray-500">GroupAgros · acesso da administração</p>
      </div>
      <Segmented value={mode} onChange={setMode} options={[['in', 'Entrar'], ['up', 'Criar conta']]} />
      <Card>
        <form onSubmit={submit} className="space-y-3">
          <Field label="E-mail"><input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Senha"><input type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Button type="submit" className="w-full" disabled={busy}>{mode === 'in' ? 'Entrar' : 'Criar conta'}</Button>
        </form>
      </Card>
    </main>
  )
}
