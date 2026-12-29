import { PlusSquare, Share, X } from 'lucide-react'
import { useState } from 'react'
import { Card } from './components'

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function InstallSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>Abra este endereço no <b>Safari</b>.</li>
      <li>Toque em <b>Compartilhar</b> <Share size={18} className="inline" />.</li>
      <li>Escolha <b>Adicionar à Tela de Início</b> <PlusSquare size={18} className="inline" />.</li>
      <li>Toque em <b>Adicionar</b> e abra pelo ícone verde.</li>
    </ol>
  )
}

export function InstallHint() {
  const [hidden, setHidden] = useState(() => !!localStorage.getItem('hideInstall'))
  if (hidden || !isIOS() || isStandalone()) return null
  return (
    <Card className="relative mx-4 mt-4 border border-emerald-300">
      <button type="button" aria-label="Fechar" className="absolute right-2 top-2 p-2" onClick={() => { localStorage.setItem('hideInstall', '1'); setHidden(true) }}><X /></button>
      <p className="mb-2 font-bold">Instale no iPhone</p>
      <InstallSteps />
    </Card>
  )
}
