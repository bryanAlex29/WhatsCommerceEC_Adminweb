import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Building2,CheckCircle2,Clock3,PauseCircle,Search,X} from 'lucide-react'
import type {Company} from '../lib/platform-contracts'
import {Input} from './ui/input'
import {Button} from './ui/button'

const companyStatuses={PENDING_ACTIVATION:'Pendiente de activación',ACTIVE:'Activa',SUSPENDED:'Suspendida'}
export function CompanyStatus({status}:{status:Company['status']}){
  const Icon=status==='ACTIVE'?CheckCircle2:status==='SUSPENDED'?PauseCircle:Clock3
  return <span className="company-status" data-status={status}><Icon aria-hidden="true" size={13}/>{companyStatuses[status]}</span>
}
/** Counts describe the loaded pages only, never a global aggregate or inferred trend. */
export function CompanyOverview({companies,loaded,more}:{companies:Company[];loaded:boolean;more:boolean}){
  const entries=[{label:'Empresas cargadas',count:companies.length,Icon:Building2},
    {label:'Activas en la lista',count:companies.filter(c=>c.status==='ACTIVE').length,Icon:CheckCircle2},
    {label:'Pendientes en la lista',count:companies.filter(c=>c.status==='PENDING_ACTIVATION').length,Icon:Clock3},
    {label:'Suspendidas en la lista',count:companies.filter(c=>c.status==='SUSPENDED').length,Icon:PauseCircle}]
  return <section aria-label="Resumen de empresas cargadas" className="company-overview">
    {entries.map(({label,count,Icon})=><div className="overview-card" key={label}><span className="overview-icon"><Icon aria-hidden="true" size={24}/></span><div><p>{label}</p><strong>{loaded?count:'—'}</strong></div></div>)}
    <p className="overview-scope">{more?'Resumen parcial: hay más empresas por cargar.':'Resumen de las empresas cargadas. No representa estadísticas globales.'}</p>
  </section>
}

export function CompanyListFilters({query,status,onQuery,onStatus,onSearch,disabled=false}:{query:string;status:string;onQuery:(v:string)=>void;onStatus:(v:string)=>void;onSearch:()=>void;disabled?:boolean}){
  return <div className="company-filter-bar"><form className="company-search-form" onSubmit={event=>{event.preventDefault();if(!disabled)onSearch()}}><label className="company-search"><Search aria-hidden="true" size={18}/><Input type="search" aria-label="Buscar en empresas cargadas por nombre o RUC" placeholder="Buscar empresa (nombre o RUC)…" value={query} onChange={e=>onQuery(e.target.value)}/></label><Button type="submit" disabled={disabled}>Buscar empresas</Button></form>
    <label className="company-state-filter"><span>Estado</span><select aria-label="Filtrar estado de empresas cargadas" value={status} onChange={e=>onStatus(e.target.value)}><option value="all">Todos</option>{Object.entries(companyStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
  </div>
}

/** Non-modal complementary panel: the company list stays available, no inert fake backdrop. */
export function WorkspacePanel({title,onClose,disabled,children}:{title:string;onClose:()=>void;disabled:boolean;children:ReactNode}){
  const ref=useRef<HTMLElement>(null)
  const[opener]=useState(()=>document.activeElement instanceof HTMLElement?document.activeElement:null)
  useEffect(()=>{ref.current?.focus();return()=>{if(opener?.isConnected)opener.focus()}},[opener])
  return <aside ref={ref} tabIndex={-1} aria-label={title} className="workspace-panel">
    <div className="panel-title"><Building2 aria-hidden="true" size={26}/><div><p className="eyebrow">ADMINISTRACIÓN</p><h2>{title}</h2></div><Button type="button" variant="ghost" disabled={disabled} aria-label={`Cerrar ${title.toLowerCase()}`} onClick={onClose}><X aria-hidden="true" size={20}/></Button></div>
    <div className="panel-content" role="region" aria-label={`Contenido desplazable de ${title.toLowerCase()}`} tabIndex={0}>{children}</div>
  </aside>
}
