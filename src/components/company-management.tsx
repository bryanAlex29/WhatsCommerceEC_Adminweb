import {useId,useState,useSyncExternalStore} from 'react'
import type {FormEvent} from 'react'
import {Button} from './ui/button'
import {Input} from './ui/input'
import type {PlatformSession} from '../lib/platform-session'
import type {Company,CompanyPatch} from '../lib/platform-contracts'

const editable=[['tradeName','Nombre comercial',150],['legalName','Razón social',250],['taxAddress','Dirección fiscal',300],['contactEmail','Correo empresarial',1024],['contactPhone','Teléfono empresarial',16]] as const
const companyValues=(company:Company)=>({tradeName:company.tradeName,legalName:company.legalName,taxAddress:company.taxAddress,contactEmail:company.contactEmail,contactPhone:company.contactPhone})

export function CompanyManagement({session,company}:{session:PlatformSession;company:Company}) {
  const state=useSyncExternalStore(session.subscribe,session.getSnapshot);const id=useId()
  const [input,setInput]=useState(()=>companyValues(company));const [confirmation,setConfirmation]=useState<'suspend'|'reactivate'|null>(null)
  const patch:CompanyPatch={}
  for(const [key]of editable)if(input[key]!==company[key])patch[key]=input[key]
  const disabled=state.busy||state.writeBlocked
  const submit=(event:FormEvent)=>{event.preventDefault();void session.updateCompany(patch)}
  return <section aria-label="Administración de esta empresa" className="space-y-5 border-t pt-4">
    <h3 className="font-semibold">Editar datos de empresa</h3>
    <p>El RUC es inmutable. Guardar estos datos no cambia usuarios, permisos ni el estado de activación.</p>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={disabled} className="grid min-w-0 gap-4 md:grid-cols-2">
        {editable.map(([key,label,max])=><div className="min-w-0 space-y-2" key={key}>
          <label htmlFor={`${id}-${key}`}>{`Editar ${label.toLowerCase()}`}</label>
          <Input id={`${id}-${key}`} required maxLength={max*2} autoComplete="off" value={input[key]} onChange={event=>setInput({...input,[key]:event.target.value})} />
        </div>)}
      </fieldset>
      <Button type="submit" className="min-h-11" disabled={disabled||Object.keys(patch).length===0}>Guardar cambios de empresa</Button>
    </form>
    {confirmation?<div role="alert" className="space-y-3 rounded-lg border border-border p-4">
      <p>{confirmation==='suspend'?'¿Suspender esta empresa? Se bloqueará su acceso comercial sin borrar datos.':'¿Levantar la suspensión? El servidor conservará pendiente a una empresa que no completó su activación inicial.'}</p>
      <Button disabled={disabled} className="min-h-11" onClick={()=>{const action=confirmation;setConfirmation(null);void session.changeCompanyStatus(action)}}>Confirmar cambio de estado</Button>
      <Button variant="outline" disabled={disabled} className="min-h-11" onClick={()=>setConfirmation(null)}>Cancelar cambio de estado</Button>
    </div>:<Button type="button" variant="outline" disabled={disabled} className="min-h-11" onClick={()=>setConfirmation(company.status==='SUSPENDED'?'reactivate':'suspend')}>{company.status==='SUSPENDED'?'Levantar suspensión':'Suspender empresa'}</Button>}
  </section>
}

const blank=()=>({name:'',address:'',email:'',phone:''})
const branchFields=[['name','Nombre de sucursal',150],['address','Dirección de sucursal',300],['email','Correo de sucursal',1024],['phone','Teléfono de sucursal',16]] as const
export function BranchManagement({session}:{session:PlatformSession}) {
  const state=useSyncExternalStore(session.subscribe,session.getSnapshot);const id=useId()
  const [editing,setEditing]=useState<string|undefined>();const [input,setInput]=useState(blank)
  const [formOpen,setFormOpen]=useState(false)
  const submit=async(event:FormEvent)=>{
    event.preventDefault();await session.saveBranch({...input,email:input.email.trim()?input.email:null,phone:input.phone.trim()?input.phone:null},editing)
    if(session.getSnapshot().outcome==='success'){setInput(blank());setEditing(undefined);setFormOpen(false)}
  }
  return <section aria-label="Sucursales de esta empresa" className="space-y-4 border-t pt-4">
    <h3 className="font-semibold">Sucursales</h3>
    <div className="flex flex-wrap gap-3">
      <Button type="button" disabled={state.busy||state.writeBlocked} onClick={()=>{setEditing(undefined);setInput(blank());setFormOpen(true)}}>Nueva sucursal</Button>
      <Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={()=>{setEditing(undefined);setInput(blank());void session.loadBranches()}}>Actualizar sucursales</Button>
      {state.branchCursor&&<Button type="button" className="min-h-11" disabled={state.busy} onClick={()=>void session.loadBranches(true)}>Cargar más sucursales</Button>}
    </div>
    {state.branchesLoaded&&state.branches.length===0&&<p>No hay sucursales registradas.</p>}
    <ul className="space-y-3">{state.branches.map(branch=><li key={branch.id} className="space-y-2 break-words rounded-lg border border-border p-3">
      <p className="font-semibold">{branch.name}</p><p>{branch.address}</p>
      {branch.email&&<p>{branch.email}</p>}{branch.phone&&<p>{branch.phone}</p>}
      <Button type="button" variant="outline" className="min-h-11" disabled={state.busy||state.writeBlocked} onClick={()=>{setFormOpen(true);setEditing(branch.id);setInput({name:branch.name,address:branch.address,email:branch.email??'',phone:branch.phone??''})}} aria-label={`Editar sucursal ${branch.name}`}>Editar sucursal</Button>
    </li>)}</ul>
    {formOpen&&<><h3 className="font-semibold">{editing?'Editar sucursal':'Registrar sucursal'}</h3>
    <p>Los contactos son opcionales; dejarlos vacíos al editar elimina únicamente ese contacto. No se traslada una sucursal a otra empresa.</p>
    <form onSubmit={event=>{void submit(event)}} className="space-y-4">
      <fieldset disabled={state.busy||state.writeBlocked} className="grid min-w-0 gap-4 md:grid-cols-2">
        {branchFields.map(([key,label,max])=><div className="min-w-0 space-y-2" key={key}>
          <label htmlFor={`${id}-${key}`}>{label}</label><Input id={`${id}-${key}`} value={input[key]} maxLength={max*2} required={key==='name'||key==='address'} autoComplete="off" onChange={event=>setInput({...input,[key]:event.target.value})} />
        </div>)}
      </fieldset>
      <Button type="submit" className="min-h-11" disabled={state.busy||state.writeBlocked}>{editing?'Guardar cambios de sucursal':'Registrar sucursal'}</Button>
      <Button type="button" variant="outline" className="min-h-11" disabled={state.busy} onClick={()=>{setEditing(undefined);setInput(blank());setFormOpen(false)}}>{editing?'Cancelar edición de sucursal':'Cancelar registro de sucursal'}</Button>
    </form></>}
  </section>
}
