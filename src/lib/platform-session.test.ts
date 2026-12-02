import { describe, expect, it, vi } from 'vitest'
import { PlatformSession } from './platform-session'
import { PlatformApiError, PlatformNetworkError, type PlatformTransport } from './platform-api'
import { branchPage, company, companyInput, companyPatch, page, tokens } from './platform-contracts'

// Synthetic fixtures only; transport simulated. Real integration has its own runner.
const id = '11111111-1111-4111-8111-111111111111'; const other = '22222222-2222-4222-8222-222222222222'
const user = { id, email: 'platform@example.test', platformRole: 'PLATFORM_ADMIN' }
const issued = () => ({ accessToken: 'e30.e30.synthetic', refreshToken: 'A'.repeat(43), refreshExpiresAt: '2026-12-01T00:00:00.000Z', tokenType: 'Bearer', expiresIn: 900, user })
const input = { tradeName: 'Synthetic', legalName: 'Synthetic Legal', ruc: '1234567890123', taxAddress: 'Synthetic Address', contactEmail: 'contact@example.test', contactPhone: '+593999999999' }
const row = (uuid = id) => ({ ...input, representation: 'FULL', id: uuid, status: 'PENDING_ACTIVATION', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' })
function setup() {
  const transport = vi.fn<PlatformTransport>(async (path, options) => {
    if (path === '/auth/login' || path === '/auth/refresh') return issued()
    if (path === '/auth/me') return user
    if (path === '/auth/logout') return undefined
    if (path === '/platform/companies' && options?.method === 'POST') return row()
    if (path === `/platform/companies/${id}`) return row()
    return { items: [row()], nextCursor: null }
  })
  return { transport, session: new PlatformSession(transport) }
}
const login = (session: PlatformSession) => session.login('platform@example.test', 'SyntheticPassword!')
it('initial access emits only recipient and resend has no body; no automatic activation',async () => {
  const f=setup(); await login(f.session); await f.session.selectCompany(id); f.transport.mockClear()
  f.transport.mockResolvedValue({accessId:other,expiresAt:'2026-12-03T12:00:00.000Z'})
  await f.session.prepareInitialAccess('initial@example.test')
  expect(f.transport).toHaveBeenLastCalledWith(`/platform/companies/${id}/initial-access`,expect.objectContaining({method:'POST',success:202,body:{email:'initial@example.test'}}))
  await f.session.prepareInitialAccess()
  expect(f.transport.mock.calls.at(-1)?.[1]?.body).toBeUndefined()
  expect(f.transport.mock.calls.at(-1)?.[0]).toBe(`/platform/companies/${id}/initial-access/resend`)
  expect(f.session.getSnapshot().selected?.status).toBe('PENDING_ACTIVATION')
})
it('uncertain initial emission blocks repeated writes until review',async () => {
  const f=setup(); await login(f.session); await f.session.selectCompany(id); f.transport.mockClear(); f.transport.mockRejectedValue(new PlatformNetworkError())
  await f.session.prepareInitialAccess('initial@example.test'); await f.session.prepareInitialAccess('initial@example.test')
  expect(f.transport).toHaveBeenCalledTimes(1); expect(f.session.getSnapshot().writeBlocked).toBe(true)
})
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done }); return { promise, resolve } }

describe('frontera de contratos de plataforma', () => {
  it('rechaza credenciales/fechas/roles/campos extra sin aceptar DTO parcial', () => {
    for (const v of [{ ...issued(), refreshToken: 'B'.repeat(43) }, { ...issued(), extra: true }, { ...issued(), refreshExpiresAt: 'bad' }]) expect(() => tokens(v)).toThrow()
    expect(() => company({ ...row(), representation: 'BASIC' })).toThrow()
    expect(() => company({ ...row(), role: 'SELLER' })).toThrow()
    expect(() => page({ items: [row(), row()], nextCursor: null })).toThrow()
    expect(() => page({ items: Array(21).fill(row()), nextCursor: null })).toThrow()
  })
  it('entrada exacta, IDNA permitido, números ASCII y campos protegidos rechazados', () => {
    expect(companyInput({ ...input, contactEmail: 'contact@compañía.ec' }).contactEmail).toBe('contact@compañía.ec')
    for (const value of [{ ...input, role: 'PLATFORM_ADMIN' }, { ...input, ruc: '１２３４５６７８９０１２３' }, { ...input, contactPhone: '593999999999' }, { ...input, contactEmail: 'josé@example.test' }]) expect(() => companyInput(value)).toThrow()
  })
})
it('login no publica hasta verificar identidad y no incluye tokens en snapshot ni carga automática', async () => {
  const { session, transport } = setup(); await session.login(' platform@example.test ', 'Synthetic WithSpace!')
  expect(session.getSnapshot().user).toEqual(user)
  expect(transport.mock.calls.map(([path]) => path)).toEqual(['/auth/login', '/auth/me'])
  expect(transport.mock.calls[0]?.[1]?.body).toEqual({ email: user.email, password: 'Synthetic WithSpace!' })
  expect(JSON.stringify(session.getSnapshot())).not.toContain(issued().refreshToken)
  expect(JSON.stringify(session.getSnapshot())).not.toContain(issued().accessToken)
  expect(new PlatformSession(transport).getSnapshot().user).toBeNull() // Reload/new instance never restores.
})
it('usuario sin privilegio vigente se revoca sin publicar datos', async () => {
  const { session, transport } = setup(); transport.mockResolvedValueOnce(issued()).mockResolvedValueOnce({ ...user, platformRole: null })
  await login(session); expect(session.getSnapshot().user).toBeNull()
  expect(transport).toHaveBeenCalledWith('/auth/logout', expect.objectContaining({ success: 204, body: { refreshToken: issued().refreshToken } }))
})
it('401 de escritura no hace refresh ni replay y limpia la sesión', async () => {
  const { session, transport } = setup(); await login(session); transport.mockClear(); transport.mockRejectedValueOnce(new PlatformApiError(401, 'ACCESS_TOKEN_EXPIRED'))
  await session.register(input)
  expect(transport.mock.calls.filter(([path]) => path === '/platform/companies')).toHaveLength(1)
  expect(transport.mock.calls.some(([path]) => path === '/auth/refresh')).toBe(false); expect(session.getSnapshot().user).toBeNull()
})
it('GET vencido renueva una vez sin extender plazo, sin repetir escritura', async () => {
  const { session, transport } = setup(); await login(session); transport.mockClear()
  transport.mockRejectedValueOnce(new PlatformApiError(401, 'ACCESS_TOKEN_EXPIRED')).mockResolvedValueOnce({ ...issued(), accessToken: 'e30.e30.rotated', refreshToken: 'Q'.repeat(43) }).mockResolvedValueOnce({ items: [row()], nextCursor: null })
  await session.loadCompanies(); expect(session.getSnapshot().loaded).toBe(true)
  expect(transport.mock.calls.map(([path]) => path)).toEqual(['/platform/companies', '/auth/refresh', '/platform/companies'])
})
it('renovación de identidad/plazo distinto no publica ni prolonga acceso', async () => {
  const { session, transport } = setup(); await login(session)
  transport.mockRejectedValueOnce(new PlatformApiError(401, 'ACCESS_TOKEN_EXPIRED')).mockResolvedValueOnce({ ...issued(), refreshExpiresAt: '2027-01-01T00:00:00.000Z' })
  await session.loadCompanies(); expect(session.getSnapshot().user).toBeNull()
})
it('registro pendiente no invita automáticamente y preserva campos normalizados', async () => {
  const { session, transport } = setup(); await login(session); transport.mockClear()
  await session.register({ ...input, tradeName: ' Synthetic ' })
  expect(transport).toHaveBeenCalledTimes(1); expect(transport.mock.calls[0]?.[1]).toMatchObject({ success: 201, method: 'POST', body: input })
  expect(session.getSnapshot().selected?.status).toBe('PENDING_ACTIVATION'); expect(session).not.toHaveProperty('invite')
})
it('retira el método y el recibo de invitaciones sin borrar las empresas consultadas', async () => {
  const { session, transport } = setup(); await login(session); await session.loadCompanies(); await session.selectCompany(id)
  expect(session).not.toHaveProperty('invite'); expect(session.getSnapshot()).not.toHaveProperty('receipt')
  expect(session.getSnapshot().companies[0]?.id).toBe(id); expect(session.getSnapshot().selected?.id).toBe(id)
  expect(transport.mock.calls.some(([path]) => /invitation/.test(path))).toBe(false)
})
it.each([[409, 'RUC_ALREADY_EXISTS'], [429, 'RATE_LIMITED'], [403, 'COMPANY_SUSPENDED']])('rechazo definitivo %i no acredita éxito ni dispara reintentos', async (status, code) => {
  const { session, transport } = setup(); await login(session); transport.mockClear(); transport.mockRejectedValueOnce(new PlatformApiError(status, code, 60))
  await session.register(input); expect(transport).toHaveBeenCalledTimes(1); expect(session.getSnapshot()).toMatchObject({ outcome: 'error', writeBlocked: false })
})
it.each([new PlatformNetworkError(), new Error('private SQL'), new PlatformApiError(503, 'SERVICE_TEMPORARILY_UNAVAILABLE')])('resultado incierto exige consulta antes de otra escritura', async error => {
  const { session, transport } = setup(); await login(session); transport.mockClear(); transport.mockRejectedValueOnce(error)
  await session.register(input); await session.register(input)
  expect(transport).toHaveBeenCalledTimes(1); expect(session.getSnapshot()).toMatchObject({ outcome: 'uncertain', writeBlocked: true })
  expect(session.getSnapshot().message).not.toContain('private SQL'); await session.loadCompanies(); expect(session.getSnapshot().writeBlocked).toBe(false)
})
it('no presenta como éxito un registro activo inesperado', async () => {
  const { session, transport } = setup(); await login(session); transport.mockResolvedValueOnce({ ...row(), status: 'ACTIVE' })
  await session.register(input); expect(session.getSnapshot().outcome).toBe('uncertain')
})
it('paginación20, cursor reinicia una sola vez y rechaza duplicados', async () => {
  const { session, transport } = setup(); await login(session)
  transport.mockResolvedValueOnce({ items: [row()], nextCursor: 'synthetic-cursor' }); await session.loadCompanies()
  transport.mockRejectedValueOnce(new PlatformApiError(400, 'INVALID_CURSOR')).mockResolvedValueOnce({ items: [row(other)], nextCursor: null }); await session.loadCompanies(true)
  expect(session.getSnapshot().companies.map(c => c.id)).toEqual([other])
  transport.mockResolvedValueOnce({ items: [row()], nextCursor: 'cursor2' }); await session.loadCompanies()
  transport.mockResolvedValueOnce({ items: [row()], nextCursor: null }); await session.loadCompanies(true)
  expect(session.getSnapshot().outcome).toBe('error')
})
it('logout descarta login/empresa tardíos aun si se ignora AbortSignal', async () => {
  const { session, transport } = setup(); const late = deferred<unknown>(); transport.mockReturnValueOnce(late.promise)
  const pending = login(session); await session.logout(); late.resolve(issued()); await pending
  expect(session.getSnapshot().user).toBeNull()
  await login(session); const companyLate = deferred<unknown>(); transport.mockReturnValueOnce(companyLate.promise)
  const selected = session.selectCompany(id); await session.logout(); companyLate.resolve(row()); await selected
  expect(session.getSnapshot()).toMatchObject({ selected: null, companies: [], user: null })
})
it('doble envío y pérdida de foco cancelan sin publicar éxito tardío', async () => {
  const { session, transport } = setup(); await login(session); transport.mockClear(); const late = deferred<unknown>(); transport.mockReturnValueOnce(late.promise)
  const pending = session.register(input); await session.register(input); expect(transport).toHaveBeenCalledTimes(1)
  session.suspend(); expect(transport.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
  late.resolve(row()); await pending; expect(session.getSnapshot()).toMatchObject({ selected: null, outcome: 'uncertain', writeBlocked: true })
  await session.focus(); expect(session.getSnapshot().loaded).toBe(true)
})
it('revocar plataforma se comprueba al recuperar foco y elimina la vista previa', async () => {
  const { session, transport } = setup(); await login(session); await session.selectCompany(id)
  session.suspend(); expect(session.getSnapshot()).toMatchObject({ selected: null, companies: [], loaded: false })
  transport.mockRejectedValueOnce(new PlatformApiError(403, 'FORBIDDEN')); await session.focus()
  expect(session.getSnapshot()).toMatchObject({ user: null, companies: [], selected: null, outcome: 'error' })
})
it('renovación incierta no repite refresh ni presenta acceso válido', async () => {
  const { session, transport } = setup(); await login(session); transport.mockClear()
  transport.mockRejectedValueOnce(new PlatformApiError(401, 'ACCESS_TOKEN_EXPIRED')).mockRejectedValueOnce(new PlatformNetworkError())
  await session.loadCompanies(); expect(session.getSnapshot().user).toBeNull()
  expect(transport.mock.calls.filter(([path]) => path === '/auth/refresh')).toHaveLength(1)
})
it('un logout tardío no sobrescribe el mensaje de un login nuevo', async () => {
  const { session, transport } = setup(); await login(session); const late = deferred<void>()
  transport.mockImplementationOnce(async () => { await late.promise; throw new PlatformNetworkError() })
  const closing = session.logout(); await login(session); late.resolve(); await closing
  expect(session.getSnapshot().user).toEqual(user)
  expect(session.getSnapshot().message).toContain('Acceso de plataforma verificado')
})

const branchRow=(companyId=id)=>({id:other,companyId,name:'Sucursal sintética',address:'Dirección sintética',email:'branch@example.test',phone:'+593999999999',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'})
it('edita solo metadatos permitidos con PATCH, sin RUC/roles/estado en body',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  transport.mockResolvedValueOnce({...row(),tradeName:'Nuevo nombre'})
  await session.updateCompany({tradeName:' Nuevo nombre '})
  expect(transport).toHaveBeenCalledTimes(1);expect(transport.mock.calls[0]?.[0]).toBe(`/platform/companies/${id}`)
  expect(transport.mock.calls[0]?.[1]).toMatchObject({method:'PATCH',body:{tradeName:'Nuevo nombre'}})
  expect(session.getSnapshot().selected?.tradeName).toBe('Nuevo nombre')
})
it('rechaza RUC, campos protegidos, controles y PATCH vacío antes de transportar',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  for(const bad of [{tradeName:'X',ruc:input.ruc},{tradeName:'X',status:'ACTIVE'},{tradeName:'bad\u0000'},{}])await session.updateCompany(bad)
  expect(transport).not.toHaveBeenCalled();expect(session.getSnapshot().outcome).toBe('error')
  expect(()=>companyPatch({tradeName:'X',companyId:other})).toThrow()
})
it('suspender y levantar suspensión son POST sin body; no activa una empresa pendiente',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  transport.mockResolvedValueOnce({...row(),status:'SUSPENDED'});await session.changeCompanyStatus('suspend')
  expect(transport.mock.calls[0]?.[0]).toBe(`/platform/companies/${id}/suspend`);expect(transport.mock.calls[0]?.[1]).not.toHaveProperty('body')
  transport.mockResolvedValueOnce(row());await session.changeCompanyStatus('reactivate')
  expect(transport.mock.calls[1]?.[0]).toBe(`/platform/companies/${id}/reactivate`)
  expect(session.getSnapshot().selected?.status).toBe('PENDING_ACTIVATION');expect(session.getSnapshot().message).toContain('sigue pendiente')
})
it('el backend autoriza el estado; una respuesta ajena o imposible no confirma cambio',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id)
  transport.mockResolvedValueOnce({...row(other),status:'SUSPENDED'});await session.changeCompanyStatus('suspend')
  expect(session.getSnapshot()).toMatchObject({outcome:'uncertain',writeBlocked:true});expect(session.getSnapshot().selected?.id).toBe(id)
})
it('sucursales se consultan bajo la empresa seleccionada y rechazan otra empresa',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  transport.mockResolvedValueOnce({items:[branchRow()],nextCursor:null});await session.loadBranches()
  expect(transport.mock.calls[0]?.[0]).toBe(`/platform/companies/${id}/branches`);expect(session.getSnapshot().branches[0]?.companyId).toBe(id)
  transport.mockResolvedValueOnce({items:[branchRow(other)],nextCursor:null});await session.loadBranches()
  expect(session.getSnapshot().branches).toEqual([]);expect(session.getSnapshot().outcome).toBe('error')
  expect(()=>branchPage({items:[branchRow(other)],nextCursor:null},id)).toThrow()
})
it('registra y edita sucursal sin trasladarla; null elimina solo contactos opcionales',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  const branchInput={name:'Sucursal sintética',address:'Dirección sintética',email:null,phone:null}
  transport.mockResolvedValueOnce({...branchRow(),email:null,phone:null});await session.saveBranch(branchInput)
  expect(transport.mock.calls[0]?.[1]).toMatchObject({method:'POST',success:201,body:branchInput})
  transport.mockResolvedValueOnce({items:[branchRow()],nextCursor:null});await session.loadBranches()
  transport.mockResolvedValueOnce({...branchRow(),email:null,phone:null});await session.saveBranch(branchInput,other)
  expect(transport.mock.calls[2]?.[0]).toBe(`/platform/companies/${id}/branches/${other}`)
  expect(transport.mock.calls[2]?.[1]).toMatchObject({method:'PATCH',body:branchInput})
  expect(session.getSnapshot().selected?.status).toBe('PENDING_ACTIVATION')
})
it('no acepta alta de sucursal con companyId protegido ni referencia de otra selección',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  const bad={name:'X',address:'Y',email:null,phone:null,companyId:other}
  await session.saveBranch(bad);await session.saveBranch({name:'X',address:'Y',email:null,phone:null},other)
  expect(transport).not.toHaveBeenCalled()
})
it('sucursales paginadas conservan cursor y limpian datos al salir del contexto',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id)
  transport.mockResolvedValueOnce({items:[branchRow()],nextCursor:'branches2'});await session.loadBranches()
  transport.mockResolvedValueOnce({items:[],nextCursor:null});await session.loadBranches(true)
  expect(transport.mock.calls.at(-1)?.[0]).toBe(`/platform/companies/${id}/branches?cursor=branches2`)
  session.suspend();expect(session.getSnapshot().branches).toEqual([])
})
it('escritura incierta de edición no se reproduce y exige revisión',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  transport.mockRejectedValueOnce(new PlatformNetworkError());await session.updateCompany({tradeName:'X'});await session.updateCompany({tradeName:'X'})
  expect(transport).toHaveBeenCalledTimes(1);expect(session.getSnapshot()).toMatchObject({outcome:'uncertain',writeBlocked:true})
})
it('logout descarta una edición tardía sin recuperar la empresa ni sus sucursales',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);const late=deferred<unknown>()
  transport.mockReturnValueOnce(late.promise);const pending=session.updateCompany({tradeName:'X'});await session.logout();late.resolve({...row(),tradeName:'X'});await pending
  expect(session.getSnapshot()).toMatchObject({user:null,selected:null,branches:[]})
})
it.each(['edit','suspend','branch'])('401 en %s no renueva ni repite una escritura',async operation=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockClear()
  transport.mockRejectedValueOnce(new PlatformApiError(401,'ACCESS_TOKEN_EXPIRED'))
  if(operation==='edit')await session.updateCompany({tradeName:'X'})
  else if(operation==='suspend')await session.changeCompanyStatus('suspend')
  else await session.saveBranch({name:'X',address:'Y',email:null,phone:null})
  expect(transport.mock.calls.filter(([path])=>path!=='/auth/logout')).toHaveLength(1)
  expect(transport.mock.calls.some(([path])=>path==='/auth/refresh')).toBe(false);expect(session.getSnapshot().user).toBeNull()
})
it('una respuesta de alta de sucursal perteneciente a otra empresa queda incierta y no se publica',async()=>{
  const {session,transport}=setup();await login(session);await session.selectCompany(id)
  transport.mockResolvedValueOnce(branchRow(other));await session.saveBranch({name:'X',address:'Y',email:null,phone:null})
  expect(session.getSnapshot()).toMatchObject({branches:[],outcome:'uncertain',writeBlocked:true})
})
