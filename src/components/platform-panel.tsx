import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Input } from './ui/input'
import { PlatformSession } from '../lib/platform-session'
import type { CompanyInput } from '../lib/platform-contracts'
import {BranchManagement,CompanyManagement} from './company-management'
import { InitialAccess } from './initial-access'

const statuses = { PENDING_ACTIVATION: 'Pendiente de activación', ACTIVE: 'Activa', SUSPENDED: 'Suspendida' }
const fields: Array<{ key: keyof CompanyInput; label: string; limit: number; hint?: string }> = [
  { key: 'tradeName', label: 'Nombre comercial', limit: 150 }, { key: 'legalName', label: 'Razón social', limit: 250 },
  { key: 'ruc', label: 'RUC', limit: 13, hint: '13 dígitos. Su formato no acredita validación legal ante el SRI.' },
  { key: 'taxAddress', label: 'Dirección fiscal', limit: 300 }, { key: 'contactEmail', label: 'Correo empresarial', limit: 1024 },
  { key: 'contactPhone', label: 'Teléfono empresarial', limit: 16, hint: 'Formato internacional: + y entre 8 y 15 dígitos.' },
]
const blank = (): CompanyInput => ({ tradeName: '', legalName: '', ruc: '', taxAddress: '', contactEmail: '', contactPhone: '' })
const actions = 'flex flex-wrap gap-3'

function Login({ session }: { session: PlatformSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const id = useId()
  useEffect(() => {
    const clear = () => { if (document.hidden) setPassword('') }
    document.addEventListener('visibilitychange', clear); return () => document.removeEventListener('visibilitychange', clear)
  }, [])
  const submit = (event: FormEvent) => { event.preventDefault(); const secret = password; setPassword(''); void session.login(email, secret) }
  return <Card><CardHeader><h2 className="text-xl font-semibold">Acceso de plataforma</h2></CardHeader><CardContent>
    <form onSubmit={submit} className="space-y-4">
      <p>Solo un administrador de plataforma vigente puede registrar empresas. No hay autorregistro público.</p>
      <div className="space-y-2"><label htmlFor={`${id}-email`}>Correo de plataforma</label><Input id={`${id}-email`} value={email} onChange={e => setEmail(e.target.value)} inputMode="email" autoComplete="username" maxLength={1024} required disabled={state.busy} /></div>
      <div className="space-y-2"><label htmlFor={`${id}-password`}>Contraseña</label><Input id={`${id}-password`} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="off" required disabled={state.busy} /></div>
      <Button type="submit" className="min-h-11" disabled={state.busy}>Ingresar a plataforma</Button>
    </form>
  </CardContent></Card>
}

function RegisterCompany({ session }: { session: PlatformSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [input, setInput] = useState(blank); const id = useId()
  const submit = async (event: FormEvent) => {
    event.preventDefault(); await session.register(input)
    if (session.getSnapshot().outcome === 'success') setInput(blank())
  }
  return <Card><CardHeader><h2 className="text-xl font-semibold">Registrar empresa</h2></CardHeader><CardContent>
    <form onSubmit={e => { void submit(e) }} className="space-y-4">
      <p>El registro deja la empresa pendiente. No crea sucursal ni usuario, ni habilita acceso comercial.</p>
      <fieldset disabled={state.busy || state.writeBlocked} className="grid min-w-0 gap-4 md:grid-cols-2">
        {fields.map(field => <div className="min-w-0 space-y-2" key={field.key}>
          <label htmlFor={`${id}-${field.key}`}>{field.label}</label>
          <Input id={`${id}-${field.key}`} value={input[field.key]} onChange={e => setInput({ ...input, [field.key]: e.target.value })} required
            maxLength={field.limit * 2} autoComplete="off" inputMode={field.key === 'ruc' ? 'numeric' : field.key === 'contactEmail' ? 'email' : field.key === 'contactPhone' ? 'tel' : 'text'}
            aria-describedby={field.hint ? `${id}-${field.key}-hint` : undefined} />
          {field.hint && <p id={`${id}-${field.key}-hint`} className="text-sm text-muted-foreground">{field.hint}</p>}
        </div>)}
      </fieldset>
      <Button type="submit" className="min-h-11" disabled={state.busy || state.writeBlocked}>Registrar empresa pendiente</Button>
    </form>
  </CardContent></Card>
}

function CompanyDetail({ session }: { session: PlatformSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const selected = state.selected
  if (!selected) return null
  return <Card><CardHeader><h2 className="break-words text-xl font-semibold">{selected.tradeName}</h2><p>Estado: {statuses[selected.status]}</p></CardHeader><CardContent className="space-y-4">
    <dl className="grid min-w-0 gap-3 break-words sm:grid-cols-2">
      {[['Razón social', selected.legalName], ['RUC', selected.ruc], ['Dirección fiscal', selected.taxAddress], ['Correo empresarial', selected.contactEmail], ['Teléfono empresarial', selected.contactPhone]].map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={() => void session.selectCompany(selected.id)}>Actualizar datos de esta empresa</Button>
    <InitialAccess key={`access:${selected.id}:${selected.status}`} session={session} />
    <CompanyManagement key={`company:${selected.id}:${selected.updatedAt}:${selected.status}`} session={session} company={selected} />
    <BranchManagement key={`branches:${selected.id}:${selected.updatedAt}:${selected.status}`} session={session} />
  </CardContent></Card>
}

export function PlatformPanel({ session: supplied }: { session?: PlatformSession }) {
  const [session] = useState(() => supplied ?? new PlatformSession())
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  useEffect(() => {
    const changed = () => { if (document.hidden) session.suspend(); else void session.focus() }
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void session.logout('La página se restauró desde el historial. Inicia sesión nuevamente.') }
    document.addEventListener('visibilitychange', changed); window.addEventListener('pageshow', restored)
    return () => { document.removeEventListener('visibilitychange', changed); window.removeEventListener('pageshow', restored) }
  }, [session])
  return <section aria-label="Gestión de plataforma" className="min-w-0 space-y-6">
    <p className="rounded-lg border-l-4 border-accent px-4 py-2 text-sm">Sesión temporal: solo memoria, sin guardar tokens en el navegador. Al recargar debes iniciar sesión nuevamente.</p>
    {state.message && <p role={state.outcome === 'error' || state.outcome === 'uncertain' ? 'alert' : 'status'} aria-live="polite" className="break-words rounded-lg border border-border p-4">{state.message}</p>}
    {state.busy && <p aria-live="polite">Operación en curso…</p>}
    {!state.user ? <Login session={session} /> : <>
      <div className={`${actions} items-center justify-between`}><p className="min-w-0 break-words">Plataforma: {state.user.email}</p>
        <Button type="button" variant="secondary" className="min-h-11" onClick={() => void session.logout()}>Cerrar sesión</Button>
      </div>
      {state.writeBlocked && <p>Las escrituras están bloqueadas por un resultado incierto. Actualiza el listado o los datos de la empresa y comprueba qué quedó registrado antes de continuar.</p>}
      <Card><CardHeader><h2 className="text-xl font-semibold">Empresas registradas</h2></CardHeader><CardContent className="space-y-4">
        <div className={actions}><Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={() => void session.loadCompanies()}>Actualizar listado de empresas</Button>
          {state.nextCursor && <Button type="button" className="min-h-11" disabled={state.busy} onClick={() => void session.loadCompanies(true)}>Cargar más empresas</Button>}
        </div>
        {!state.loaded && <p>Carga el listado para consultar los metadatos empresariales autorizados.</p>}
        {state.loaded && state.companies.length === 0 && <p>No hay empresas en este listado.</p>}
        <ul className="space-y-3">{state.companies.map(row => <li className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3" key={row.id}>
          <div className="min-w-0 break-words"><p className="font-semibold">{row.tradeName}</p><p>{statuses[row.status]}</p></div>
          <Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={() => void session.selectCompany(row.id)} aria-label={`Consultar empresa ${row.tradeName}`}>Consultar empresa</Button>
        </li>)}</ul>
      </CardContent></Card>
      <CompanyDetail key={state.selected?.id ?? 'none'} session={session} />
      <RegisterCompany session={session} />
      <p className="text-sm">Este panel administra metadatos empresariales, no concede acceso global a conversaciones, productos, clientes o ventas.</p>
    </>}
  </section>
}
