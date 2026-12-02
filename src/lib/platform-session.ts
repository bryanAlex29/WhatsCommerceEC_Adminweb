import { createPlatformTransport, PlatformApiError, type PlatformTransport, type RequestOptions } from './platform-api.ts'
import { branch, branchInput, branchPage, company, companyInput, companyPatch, ContractError, page, tokens, user, uuid, type Branch, type BranchInput, type Company, type CompanyInput, type CompanyPatch, type Tokens, type User } from './platform-contracts.ts'
import { email, initialAccessReceipt } from './platform-contracts.ts'

export type PlatformState = { user: User | null; companies: Company[]; selected: Company | null; nextCursor: string | null; loaded: boolean; busy: boolean; message: string; writeBlocked: boolean; outcome: 'none' | 'success' | 'error' | 'uncertain'; branches:Branch[]; branchCursor:string|null; branchesLoaded:boolean }
const noBranches=()=>({branches:[] as Branch[],branchCursor:null,branchesLoaded:false})
const empty = (): PlatformState => ({ user: null, companies: [], selected: null, nextCursor: null, loaded: false, busy: false, message: '', writeBlocked: false, outcome: 'none',...noBranches() })
type Context = { generation: number; revision: number }
class StaleResponse extends Error {}
const uncertain = 'No se pudo confirmar el resultado. No se repetirá la operación automáticamente. Actualiza y revisa los datos antes de decidir otra operación.'
function validated<T>(work:()=>T):T {try{return work()}catch{throw new PlatformApiError(400,'VALIDATION_ERROR')}}
function cleanInput(value:object):Record<string,unknown> {
  return Object.fromEntries(Object.entries(value).map(([k,v])=>{
    if(typeof v==='string'&&/[\p{Cc}\p{Cs}]/u.test(v))throw new ContractError()
    return[k,typeof v==='string'?v.trim():v]
  }))
}

/** Tokens never enter snapshots, browser storage, cookies or URLs. */
export class PlatformSession {
  private state = empty()
  private transport: PlatformTransport
  private listeners = new Set<() => void>()
  private access: string | null = null
  private refresh: string | null = null
  private expiry: string | null = null
  private generation = 0
  private revision = 0
  private hidden = false
  private writing = false
  private controllers = new Set<AbortController>()
  private renewal: Promise<void> | null = null
  constructor(transport: PlatformTransport = createPlatformTransport()) { this.transport = transport }
  getSnapshot = (): PlatformState => this.state
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private update(patch: Partial<PlatformState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach(fn => fn()) }
  private context(): Context { return { generation: this.generation, revision: this.revision } }
  private current(c: Context) { return c.generation === this.generation && c.revision === this.revision }
  private check(c: Context) { if (!this.current(c)) throw new StaleResponse() }
  private async call(path: string, options: RequestOptions = {}) {
    const controller = new AbortController(); this.controllers.add(controller)
    try { return await this.transport(path, { ...options, signal: controller.signal }) } finally { this.controllers.delete(controller) }
  }
  private async revoke(token: string): Promise<boolean> {
    try { await this.transport('/auth/logout', { method: 'POST', success: 204, body: { refreshToken: token } }); return true } catch { return false }
  }
  async logout(reason = 'Acceso local cerrado.', outcome: PlatformState['outcome'] = 'none'): Promise<void> {
    const refresh = this.refresh
    this.generation++; this.revision++; this.controllers.forEach(c => c.abort()); this.controllers.clear()
    this.access = null; this.refresh = null; this.expiry = null; this.renewal = null; this.writing = false
    this.state = empty(); this.update({ message: reason, outcome })
    const generation = this.generation
    if (refresh && !await this.revoke(refresh) && generation === this.generation) this.update({ message: `${reason} No se confirmó la revocación remota.` })
  }
  private async run(work: (context: Context) => Promise<void>, write = false): Promise<void> {
    if (this.state.busy || this.hidden || (write && this.state.writeBlocked)) return
    const c = this.context(); this.writing = write; this.update({ busy: true, message: '', outcome: 'none' })
    try { await work(c) }
    catch (error) {
      if (!this.current(c)) return
      if (error instanceof StaleResponse) return
      if (error instanceof PlatformApiError && (error.status === 401 || (error.status === 403 && error.code === 'FORBIDDEN'))) {
        await this.logout(error.message, 'error'); return
      }
      const definitive = error instanceof PlatformApiError && [400, 401, 403, 404, 409, 429].includes(error.status)
      const wait = error instanceof PlatformApiError && error.retryAfter ? ` Espera ${error.retryAfter} segundos.` : ''
      this.update({ outcome: write && !definitive ? 'uncertain' : 'error', writeBlocked: write && !definitive,
        message: write && !definitive ? uncertain : error instanceof PlatformApiError || error instanceof ContractError ? `${error.message}${wait}` : 'No se pudo completar la operación de forma segura.' })
    } finally { if (this.current(c)) { this.writing = false; this.update({ busy: false }) } }
  }
  async login(address: string, password: string): Promise<void> {
    if (this.state.user || this.state.busy || this.hidden) return
    // A new login also owns a new epoch: an earlier logout's uncertain reply
    // must not overwrite this attempt or its newly authenticated view.
    this.generation++; this.revision++
    await this.run(async c => {
      if (!address.trim() || address.length > 1024 || !password || [...password].length > 128) throw new PlatformApiError(400, 'VALIDATION_ERROR')
      let issued: Tokens | undefined
      try {
        issued = tokens(await this.call('/auth/login', { method: 'POST', body: { email: address.trim(), password } }))
        this.check(c)
        const self = user(await this.call('/auth/me', { access: issued.accessToken })); this.check(c)
        if (self.id !== issued.user.id) throw new ContractError()
        if (self.platformRole !== 'PLATFORM_ADMIN') throw new PlatformApiError(403, 'FORBIDDEN')
        this.access = issued.accessToken; this.refresh = issued.refreshToken; this.expiry = issued.refreshExpiresAt
        this.update({ user: self, message: 'Acceso de plataforma verificado. La sesión solo existe en esta página.', outcome: 'success' })
      } catch (error) { if (issued) await this.revoke(issued.refreshToken); throw error }
    })
  }
  private async renew(c: Context): Promise<void> {
    if (this.renewal) return this.renewal
    const token = this.refresh
    const flight = (async () => {
      let issued: Tokens | undefined
      try {
        if (!token) throw new PlatformApiError(401, 'UNAUTHENTICATED')
        issued = tokens(await this.call('/auth/refresh', { method: 'POST', body: { refreshToken: token } }))
        this.check(c)
        if (issued.user.id !== this.state.user?.id || issued.refreshExpiresAt !== this.expiry || issued.user.platformRole !== 'PLATFORM_ADMIN') throw new ContractError()
        this.access = issued.accessToken; this.refresh = issued.refreshToken
      } catch (error) {
        if (issued) await this.revoke(issued.refreshToken)
        if (c.generation === this.generation) await this.logout('No se pudo confirmar la renovación. Inicia sesión nuevamente.', 'error')
        throw error
      }
    })()
    this.renewal = flight
    try { await flight } finally { if (this.renewal === flight) this.renewal = null }
  }
  private async read(path: string, c: Context): Promise<unknown> {
    if (!this.access || !this.state.user) throw new PlatformApiError(401, 'UNAUTHENTICATED')
    const access = this.access
    try { const result = await this.call(path, { access }); this.check(c); return result }
    catch (error) {
      this.check(c)
      if (!(error instanceof PlatformApiError) || error.status !== 401 || error.code !== 'ACCESS_TOKEN_EXPIRED') throw error
      if (this.access === access) await this.renew(c)
      this.check(c)
      const result = await this.call(path, { access: this.access! }); this.check(c); return result
    }
  }
  async loadCompanies(more = false): Promise<void> {
    if (!this.state.user || (more && !this.state.nextCursor)) return
    await this.run(async c => {
      let cursor = more ? this.state.nextCursor : null; let restarted = false
      if (!more) this.update({ companies: [], nextCursor: null, selected: null, loaded: false,...noBranches() })
      while (true) {
        try {
          const result = page(await this.read(`/platform/companies${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, c)); this.check(c)
          const previous = cursor ? this.state.companies : []
          if ((cursor && cursor === result.nextCursor) || result.items.some(row => previous.some(old => old.id === row.id))) throw new ContractError()
          this.update({ companies: [...previous, ...result.items], nextCursor: result.nextCursor, loaded: true, writeBlocked: false }); return
        } catch (error) {
          if (error instanceof PlatformApiError && error.status === 400 && error.code === 'INVALID_CURSOR' && !restarted) { this.check(c); restarted = true; cursor = null; this.update({ companies: [], nextCursor: null, loaded: false }); continue }
          throw error
        }
      }
    })
  }
  async selectCompany(id: string): Promise<void> {
    if (!this.state.user) return
    await this.run(async c => {
      uuid(id); this.update({ selected: null,...noBranches() })
      const result = company(await this.read(`/platform/companies/${encodeURIComponent(id)}`, c)); this.check(c)
      if (result.id !== id) throw new ContractError()
      this.update({ selected: result, writeBlocked: false })
    })
  }
  async register(input: CompanyInput): Promise<void> {
    if (!this.state.user) return
    await this.run(async c => {
      const clean=validated(()=>companyInput(cleanInput(input)))
      const result = company(await this.call('/platform/companies', { method: 'POST', success: 201, access: this.access!, body: clean })); this.check(c)
      if (result.status !== 'PENDING_ACTIVATION' || result.ruc !== clean.ruc) throw new ContractError()
      this.update({ companies: [], loaded: false, nextCursor: null, selected: result,...noBranches(), outcome: 'success', message: 'Empresa registrada y pendiente de activación. No se creó ningún usuario ni se activó acceso comercial.' })
    }, true)
  }
  async updateCompany(input:CompanyPatch):Promise<void> {
    if(!this.state.user||!this.state.selected)return
    const selected=this.state.selected
    await this.run(async c=>{
      const clean=validated(()=>companyPatch(cleanInput(input)))
      const result=company(await this.call(`/platform/companies/${selected.id}`,{method:'PATCH',access:this.access!,body:clean}));this.check(c)
      if(result.id!==selected.id||result.ruc!==selected.ruc)throw new ContractError()
      this.update({selected:result,companies:this.state.companies.map(row=>row.id===result.id?result:row),outcome:'success',message:'Datos empresariales actualizados.'})
    },true)
  }
  async prepareInitialAccess(address?:string):Promise<void> {
    if (!this.state.user || !this.state.selected) return
    const selected = this.state.selected
    await this.run(async c => {
      if (selected.status !== 'PENDING_ACTIVATION') throw new PlatformApiError(409,'INITIAL_COMPANY_STATE')
      const recipient = address === undefined ? undefined : validated(() => email(address.trim()))
      const receipt = initialAccessReceipt(await this.call(`/platform/companies/${selected.id}/initial-access${recipient === undefined ? '/resend' : ''}`,
        { method:'POST',success:202,access:this.access!,...(recipient === undefined ? {} : { body:{ email:recipient } }) }))
      this.check(c)
      this.update({ outcome:'success',message:`Acceso inicial ${recipient === undefined ? 'reemitido' : 'preparado'} para entrega por correo. Vence: ${receipt.expiresAt}. La entrega aún no está confirmada. La empresa sigue pendiente hasta el cambio de contraseña en el móvil.` })
    },true)
  }
  async changeCompanyStatus(action:'suspend'|'reactivate'):Promise<void> {
    if(!this.state.user||!this.state.selected)return
    const selected=this.state.selected
    await this.run(async c=>{
      if(!['suspend','reactivate'].includes(action)||(action==='reactivate'&&selected.status!=='SUSPENDED'))throw new PlatformApiError(409,'STATE_CONFLICT')
      const result=company(await this.call(`/platform/companies/${selected.id}/${action}`,{method:'POST',access:this.access!}));this.check(c)
      if(result.id!==selected.id||result.ruc!==selected.ruc||(action==='suspend'?result.status!=='SUSPENDED':!['ACTIVE','PENDING_ACTIVATION'].includes(result.status)))throw new ContractError()
      this.update({selected:result,companies:this.state.companies.map(row=>row.id===result.id?result:row),...noBranches(),outcome:'success',message:action==='suspend'?'Empresa suspendida. Los datos se conservan.':result.status==='ACTIVE'?'Empresa reactivada.':'Suspensión levantada. La empresa sigue pendiente de activación.'})
    },true)
  }
  async loadBranches(more=false):Promise<void> {
    if(!this.state.user||!this.state.selected||(more&&!this.state.branchCursor))return
    const id=this.state.selected.id
    await this.run(async c=>{
      let cursor=more?this.state.branchCursor:null;let restarted=false
      if(!more)this.update(noBranches())
      while(true) {
        try {
          const result=branchPage(await this.read(`/platform/companies/${id}/branches${cursor?`?cursor=${encodeURIComponent(cursor)}`:''}`,c),id);this.check(c)
          const previous=cursor?this.state.branches:[]
          if((cursor&&cursor===result.nextCursor)||result.items.some(row=>previous.some(old=>old.id===row.id)))throw new ContractError()
          this.update({branches:[...previous,...result.items],branchCursor:result.nextCursor,branchesLoaded:true,writeBlocked:false});return
        }catch(error){
          if(error instanceof PlatformApiError&&error.code==='INVALID_CURSOR'&&!restarted){this.check(c);restarted=true;cursor=null;this.update(noBranches());continue}
          throw error
        }
      }
    })
  }
  async saveBranch(input:BranchInput,id?:string):Promise<void> {
    if(!this.state.user||!this.state.selected)return
    const companyId=this.state.selected.id
    await this.run(async c=>{
      const clean=validated(()=>branchInput(cleanInput(input)))
      if(id!==undefined){validated(()=>uuid(id));if(!this.state.branches.some(row=>row.id===id&&row.companyId===companyId))throw new PlatformApiError(400,'VALIDATION_ERROR')}
      const result=branch(await this.call(`/platform/companies/${companyId}/branches${id?`/${id}`:''}`,{method:id?'PATCH':'POST',success:id?200:201,access:this.access!,body:clean}));this.check(c)
      if(result.companyId!==companyId||(id&&result.id!==id))throw new ContractError()
      this.update({...noBranches(),outcome:'success',message:`Sucursal ${id?'actualizada':'registrada'}. Actualiza el listado de sucursales para consultarla.`})
    },true)
  }
  suspend() {
    this.hidden = true; this.revision++; this.controllers.forEach(c => c.abort()); this.controllers.clear()
    const pending = this.writing; this.writing = false
    this.update({ companies: [], selected: null, nextCursor: null, loaded: false, busy: false,...noBranches(),
      ...(pending ? { writeBlocked: true, outcome: 'uncertain' as const, message: uncertain } : {}) })
  }
  async focus() { this.hidden = false; if (this.state.user) await this.loadCompanies() }
}
