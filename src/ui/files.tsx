import { Download, Share } from 'lucide-react'
import { Button, Card, useAction } from './components'

/** No iPhone o caminho confiável é o menu Compartilhar, acionado por um toque próprio. */
export function FileReady({ file }: { file: File }) {
  const run = useAction()
  const canShare = !!navigator.canShare?.({ files: [file] })
  const download = () => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  return (
    <Card className="space-y-2 ring-2 ring-emerald-500">
      <p className="break-all font-semibold">Arquivo pronto: {file.name}</p>
      {canShare && <Button className="w-full" onClick={() => run(() => navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') throw e }))}><Share size={20} /> Compartilhar ou salvar</Button>}
      <Button kind={canShare ? 'plain' : 'primary'} className="w-full" onClick={download}><Download size={20} /> Baixar</Button>
    </Card>
  )
}
