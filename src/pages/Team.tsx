import { ChevronRight, Search, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { WEEKDAYS } from '../lib/dates'
import { restDays } from '../lib/logic'
import { EmployeeForm } from '../ui/EmployeeForm'
import { Page } from '../ui/Page'
import { Avatar, Button, Card, Segmented } from '../ui/components'
import { useStore } from '../ui/data'

export default function Team() {
  const { employees, today } = useStore()
  const [params, setParams] = useSearchParams()
  const [show, setShow] = useState<'on' | 'off'>('on')
  const [q, setQ] = useState('')
  const list = employees.filter((e) => e.active === (show === 'on') && `${e.full_name} ${e.nickname} ${e.job_title} ${e.sector}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Page title="Equipe">
      <Button className="min-h-14 w-full" onClick={() => setParams({ novo: '1' })}><UserPlus /> Cadastrar funcionário</Button>
      <Segmented value={show} onChange={setShow} options={[['on', 'Ativos'], ['off', 'Inativos']]} />
      <div className="relative">
        <Search className="absolute left-3 top-3.5 text-gray-400" size={20} />
        <input className="!pl-10" placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!list.length && <Card className="text-gray-500">Nenhum funcionário aqui.</Card>}
      {list.map((e) => (
        <Link key={e.id} to={`/equipe/${e.id}`} className="block">
          <Card className="flex items-center gap-3">
            <Avatar e={e} size="size-14" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{e.full_name}</p>
              <p className="truncate text-sm text-gray-500">{[e.job_title, e.sector].filter(Boolean).join(' · ') || 'Sem função informada'}</p>
              <p className="text-sm text-blue-700">Folga: {restDays(e, today).map((d) => WEEKDAYS[d]).join(' e ') || 'não definida'}</p>
            </div>
            <ChevronRight className="text-gray-400" />
          </Card>
        </Link>
      ))}
      {params.get('novo') && <EmployeeForm onClose={() => setParams({}, { replace: true })} />}
    </Page>
  )
}
