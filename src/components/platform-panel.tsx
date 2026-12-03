import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import logo from '../assets/whatscommerce-logo-transparent.png'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Input } from './ui/input'
import { PlatformSession } from '../lib/platform-session'
import type { CompanyInput } from '../lib/platform-contracts'
import {BranchManagement,CompanyManagement} from './company-management'
import { InitialAccess } from './initial-access'
import {Building2,ChevronRight,Eye,LogOut,Plus,RefreshCw,ShieldCheck,Store} from 'lucide-react'
import {CompanyListFilters,CompanyOverview,CompanyStatus,WorkspacePanel} from './workspace-controls'
import {filterCompanies} from '../lib/company-filter'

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
  return <div className="login-layout"><div className="login-intro"><p className="eyebrow">ADMINISTRACIÓN DE PLATAFORMA</p><h1>Un espacio claro.<br/>Todo en orden.</h1><p>Gestiona empresas y sucursales desde un solo lugar.</p></div><Card className="login-card"><CardHeader><img src={logo} alt="WhatsCommerce EC" className="brand-logo"/><p className="eyebrow">BIENVENIDO</p><h2 className="text-2xl font-semibold">Acceso de plataforma</h2></CardHeader><CardContent>
    <form onSubmit={submit} className="space-y-4">
      <p className="form-description">Ingresa con tu cuenta de administrador de plataforma.</p>
      <div className="space-y-2"><label htmlFor={`${id}-email`}>Correo de plataforma</label><Input id={`${id}-email`} value={email} onChange={e => setEmail(e.target.value)} inputMode="email" autoComplete="username" maxLength={1024} required disabled={state.busy} /></div>
      <div className="space-y-2"><label htmlFor={`${id}-password`}>Contraseña</label><Input id={`${id}-password`} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="off" required disabled={state.busy} /></div>
      <Button type="submit" className="min-h-11 w-full" disabled={state.busy}>Ingresar a plataforma</Button>
      <p className="form-description">Acceso restringido. No hay autorregistro público.</p>
    </form>
  </CardContent></Card></div>
}

function RegisterCompany({ session,onRegistered,onCancel }: { session: PlatformSession;onRegistered:()=>void;onCancel:()=>void }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [input, setInput] = useState(blank); const id = useId()
  const submit = async (event: FormEvent) => {
    event.preventDefault(); await session.register(input)
    if (session.getSnapshot().outcome === 'success') {setInput(blank());onRegistered()}
  }
  return <Card><CardHeader><h3 className="text-lg font-semibold">Datos generales</h3><p className="form-description">Registra una nueva empresa en la plataforma.</p></CardHeader><CardContent>
    <form onSubmit={e => { void submit(e) }} className="space-y-4">
      <p>El registro deja la empresa pendiente. No crea sucursal ni usuario, ni habilita acceso comercial.</p>
      <fieldset disabled={state.busy || state.writeBlocked} className="grid min-w-0 gap-4">
        {fields.map(field => <div className="min-w-0 space-y-2" key={field.key}>
          <label className="required-label" htmlFor={`${id}-${field.key}`}>{field.label}</label>
          <Input id={`${id}-${field.key}`} value={input[field.key]} onChange={e => setInput({ ...input, [field.key]: e.target.value })} required
            maxLength={field.limit * 2} autoComplete="off" inputMode={field.key === 'ruc' ? 'numeric' : field.key === 'contactEmail' ? 'email' : field.key === 'contactPhone' ? 'tel' : 'text'}
            aria-describedby={field.hint ? `${id}-${field.key}-hint` : undefined} />
          {field.hint && <p id={`${id}-${field.key}-hint`} className="text-sm text-muted-foreground">{field.hint}</p>}
        </div>)}
      </fieldset>
      <div className="panel-form-actions"><Button type="button" variant="outline" disabled={state.busy} onClick={onCancel}>Cancelar</Button><Button type="submit" className="min-h-11" disabled={state.busy || state.writeBlocked}>Registrar empresa pendiente</Button></div>
    </form>
  </CardContent></Card>
}

function CompanyDetail({ session }: { session: PlatformSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const selected = state.selected
  const [section,setSection]=useState<'general'|'edit'|'branches'|'access'>('general')
  if (!selected) return null
  const activeSection=section==='access'&&selected.status!=='PENDING_ACTIVATION'?'general':section
  return <Card className="detail-card"><CardHeader><p className="eyebrow">FICHA DE EMPRESA</p><h2 className="break-words text-2xl font-semibold">{selected.tradeName}</h2><p className="company-status" data-status={selected.status}>Estado: {statuses[selected.status]}</p></CardHeader><CardContent className="space-y-6">
    <nav aria-label="Secciones de empresa" className="detail-tabs">
      {([['general','Información general'],['edit','Editar empresa'],['branches','Sucursales'],...(selected.status==='PENDING_ACTIVATION'?[['access','Acceso inicial'] as const]:[])] as const).map(([key,label])=><button type="button" key={key} disabled={state.busy} aria-current={activeSection===key?'page':undefined} onClick={()=>{setSection(key);if(key==='branches')void session.loadBranches()}}>{label}</button>)}
    </nav>
    {activeSection==='general'&&<><dl className="company-facts grid min-w-0 gap-6 break-words sm:grid-cols-2">
      {[['Razón social', selected.legalName], ['RUC', selected.ruc], ['Dirección fiscal', selected.taxAddress], ['Correo empresarial', selected.contactEmail], ['Teléfono empresarial', selected.contactPhone]].map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={() => void session.selectCompany(selected.id)}>Actualizar datos de esta empresa</Button>
    </>}
    {activeSection==='access'&&<InitialAccess key={`access:${selected.id}:${selected.status}`} session={session} />}
    {activeSection==='edit'&&<CompanyManagement key={`company:${selected.id}:${selected.updatedAt}:${selected.status}`} session={session} company={selected} />}
    {activeSection==='branches'&&<BranchManagement key={`branches:${selected.id}:${selected.updatedAt}:${selected.status}`} session={session} />}
  </CardContent></Card>
}

export function PlatformPanel({ session: supplied }: { session?: PlatformSession }) {
  const [session] = useState(() => supplied ?? new PlatformSession())
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [query,setQuery]=useState('');const [status,setStatus]=useState('all')
  const listedCompanies=filterCompanies(state.companies,query,status)
  const [route,setRoute]=useState<{userId:string|undefined;view:'companies'|'register'|'detail'}>(()=>({userId:state.user?.id,view:state.selected?'detail':'companies'}))
  const view=route.userId===state.user?.id?route.view:'companies'
  const navigate=(next:typeof route.view)=>setRoute({userId:state.user?.id,view:next})
  useEffect(() => {
    const changed = () => { if (document.hidden) session.suspend(); else void session.focus() }
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void session.logout('La página se restauró desde el historial. Inicia sesión nuevamente.') }
    document.addEventListener('visibilitychange', changed); window.addEventListener('pageshow', restored)
    return () => { document.removeEventListener('visibilitychange', changed); window.removeEventListener('pageshow', restored) }
  }, [session])
  return <section aria-label="Gestión de plataforma" className={state.user?'platform-shell':'login-shell'}>
    {state.user&&<aside className="platform-sidebar"><a href="#platform-content" className="brand-link sidebar-brand-name">WhatsCommerce EC</a><p className="eyebrow">ADMINISTRACIÓN DE PLATAFORMA</p><nav aria-label="Navegación principal"><button type="button" disabled={state.busy} aria-current="page" onClick={()=>navigate('companies')}><Store aria-hidden="true" size={21}/>Empresas</button></nav><div className="sidebar-account"><div className="account-identity"><span className="account-avatar" aria-hidden="true"><ShieldCheck size={22}/></span><div><strong>Administrador</strong><p>Plataforma</p></div></div><p className="break-words text-sm">Plataforma: {state.user.email}</p><Button type="button" variant="outline" onClick={()=>{navigate('companies');void session.logout()}}><LogOut aria-hidden="true" size={17}/>Cerrar sesión</Button></div></aside>}
    <div id="platform-content" className="platform-content">
    {state.user&&<header className="workspace-header"><div><nav aria-label="Ruta actual" className="workspace-breadcrumb"><span>Administración</span><ChevronRight size={15} aria-hidden="true"/><span>Empresas</span></nav><div className="workspace-title"><Store aria-hidden="true" size={34}/><div><h1>Empresas</h1><p>Gestiona las empresas registradas en la plataforma.</p></div></div></div><img src={logo} alt="WhatsCommerce EC" className="workspace-logo"/></header>}
    {state.message && (!state.user||view==='companies')&&<p role={state.outcome === 'error' || state.outcome === 'uncertain' ? 'alert' : 'status'} aria-live="polite" className="break-words rounded-lg border border-border p-4">{state.message}</p>}
    {state.busy && <p aria-live="polite">Operación en curso…</p>}
    {!state.user ? <Login session={session} /> : <>
      {state.writeBlocked && <p>Las escrituras están bloqueadas por un resultado incierto. Actualiza el listado o los datos de la empresa y comprueba qué quedó registrado antes de continuar.</p>}
      <CompanyOverview companies={state.companies} loaded={state.loaded} more={!!state.nextCursor}/>
      <div className={`workspace-columns ${view!=='companies'?'has-panel':''}`}>
      <Card className="companies-card"><CardHeader><div className="list-heading"><Store size={28} aria-hidden="true"/><div><h2 className="text-xl font-semibold">Empresas registradas</h2><p className="form-description">Consulta y administra los datos de cada empresa.</p></div><Button type="button" disabled={state.busy||state.writeBlocked} onClick={()=>navigate('register')}><Plus aria-hidden="true" size={18}/>Nueva empresa</Button></div></CardHeader><CardContent className="space-y-4">
        <CompanyListFilters query={query} status={status} onQuery={setQuery} onStatus={setStatus} disabled={state.busy} onSearch={()=>{if(!state.loaded)void session.loadCompanies()}}/>
        <p className="form-description">Los filtros se aplican solo a las empresas cargadas. Carga más para ampliar la lista.</p>
        {!state.loaded && <p>Carga el listado para consultar los metadatos empresariales autorizados.</p>}
        {state.loaded && state.companies.length === 0 && <p>No hay empresas en este listado.</p>}
        {state.loaded&&state.companies.length>0&&listedCompanies.length===0&&<p>No hay coincidencias en las empresas cargadas.</p>}
        <div className="company-table-wrap"><table className="company-table"><caption className="sr-only">Listado de empresas cargadas</caption><thead><tr><th>Empresa</th><th>RUC / Identificación</th><th>Estado</th><th>Fecha de registro</th><th><span className="sr-only">Acciones</span></th></tr></thead><tbody>{listedCompanies.map(row=><tr key={row.id}><td><span className="company-row-identity"><span className="company-row-icon"><Building2 aria-hidden="true" size={22}/></span><span><span className="company-name">{row.tradeName}</span><span className="company-legal-name">{row.legalName}</span></span></span></td><td>{row.ruc}</td><td><CompanyStatus status={row.status}/></td><td><time dateTime={row.createdAt}>{new Intl.DateTimeFormat('es-EC',{dateStyle:'medium'}).format(new Date(row.createdAt))}</time></td><td><Button type="button" variant="ghost" disabled={state.busy} onClick={()=>{void session.selectCompany(row.id).then(()=>{if(session.getSnapshot().selected?.id===row.id)navigate('detail')})}} aria-label={`Consultar empresa ${row.tradeName}`}><Eye aria-hidden="true" size={18}/></Button></td></tr>)}</tbody></table></div>
        <div className="list-footer"><p>Mostrando {listedCompanies.length} de {state.companies.length} empresas cargadas</p><div className={actions}><Button type="button" variant="outline" aria-label="Actualizar listado de empresas" disabled={state.busy} onClick={()=>void session.loadCompanies()}><RefreshCw aria-hidden="true" size={16}/>Actualizar</Button>{state.nextCursor&&<Button type="button" disabled={state.busy} onClick={()=>void session.loadCompanies(true)}>Cargar más empresas</Button>}</div></div>
      </CardContent></Card>
      {view!=='companies'&&<WorkspacePanel key={view} title={view==='register'?'Nueva empresa':'Detalle de empresa'} disabled={state.busy} onClose={()=>navigate('companies')}>
        {state.message&&<p role={state.outcome==='error'||state.outcome==='uncertain'?'alert':'status'} className="panel-feedback">{state.message}</p>}
        {view==='detail'?<><CompanyDetail key={state.selected?.id??'none'} session={session}/>{!state.selected&&!state.busy&&<p>Empresa no disponible. Vuelve al listado para consultar de nuevo.</p>}</>:<RegisterCompany session={session} onRegistered={()=>navigate('detail')} onCancel={()=>navigate('companies')}/>}
      </WorkspacePanel>}
      </div>
      <p className="scope-note">Administración empresarial. Sin acceso global a datos comerciales.</p>
    </>}
    <p className="session-note">Sesión solo en memoria. Al recargar debes iniciar sesión nuevamente.</p>
    </div>
  </section>
}
