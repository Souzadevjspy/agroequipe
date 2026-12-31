import { ChevronRight, Search, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { WEEKDAYS } from '../lib/dates'
import { restDays } from '../lib/logic'
import { EmployeeForm } from '../ui/EmployeeForm'
import { Page } from '../ui/Page'
import { Avatar, Button, Card, Segmented, cx } from '../ui/components'
import { useStore } from '../ui/data'

export default function Team() {
  const { employees, today } = useStore()
  const [params, setParams] = useSearchParams()
  const [show, setShow] = useState<'on' | 'off'>('on')
  const [q, setQ] = useState('')
  const list = employees.filter((e) => e.active === (show === 'on') && `${e.full_name} ${e.nickname} ${e.job_title} ${e.sector}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Page title="Equipe" subtitle={`${employees.filter((e) => e.active).length} funcionário(s) ativo(s)`}>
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
              {!restDays(e, today).length ? <p className="mt-1 text-xs font-bold text-blue-700">Folga livre</p> : <p className="mt-1.5 flex gap-1" aria-label={`Folga: ${restDays(e, today).map((d) => WEEKDAYS[d]).join(' e ') || 'não definida'}`}>
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <span key={d} className={cx('grid size-5 place-items-center rounded-md text-[10px] font-extrabold', restDays(e, today).includes(d) ? 'bg-blue-600 text-white' : 'bg-canvas text-forest/35')}>{WEEKDAYS[d][0]}</span>
                ))}
              </p>}
            </div>
            <ChevronRight className="text-gray-400" />
          </Card>
        </Link>
      ))}
      {params.get('novo') && <EmployeeForm onClose={() => setParams({}, { replace: true })} />}
    </Page>
  )
}
