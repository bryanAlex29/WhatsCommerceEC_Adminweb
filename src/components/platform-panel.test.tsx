import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PlatformPanel } from './platform-panel'
import { PlatformSession } from '../lib/platform-session'
import { PlatformApiError, type PlatformTransport } from '../lib/platform-api'

const id = '11111111-1111-4111-8111-111111111111'
const user = { id, email: 'platform@example.test', platformRole: 'PLATFORM_ADMIN' }
const input = { tradeName: 'Empresa sintética', legalName: 'Razón sintética', ruc: '1234567890123', taxAddress: 'Dirección sintética', contactEmail: 'contact@example.test', contactPhone: '+593999999999' }
const row = { ...input, representation: 'FULL', id, status: 'PENDING_ACTIVATION', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
function setup() {
  const transport = vi.fn<PlatformTransport>(async (path, options) => {
    if (path === '/auth/login') return { accessToken: 'e30.e30.synthetic', refreshToken: 'A'.repeat(43), refreshExpiresAt: '2026-12-01T00:00:00.000Z', tokenType: 'Bearer', expiresIn: 900, user }
    if (path === '/auth/me') return user
    if (path === '/auth/logout') return undefined
    if (options?.method === 'POST' || path === `/platform/companies/${id}`) return row
    return { items: [row], nextCursor: null }
  })
  const session = new PlatformSession(transport); return { session, transport }
}
async function login(session: PlatformSession) { await act(async () => session.login(user.email, 'SyntheticPassword!')) }

describe('formularios AdminWeb, API explícitamente simulada', () => {
  it('acceso inicial exige confirmación y no muestra contraseña ni promete activación inmediata',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);render(<PlatformPanel session={session}/>);
    fireEvent.click(screen.getByRole('button',{name:'Acceso inicial'}));
    const submit=screen.getByRole('button',{name:'Preparar acceso por correo'});expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Correo de acceso del administrador'),{target:{value:'initial@example.test'}});
    fireEvent.click(screen.getByLabelText('Confirmo que el cliente indicó este correo de acceso.'));
    transport.mockResolvedValueOnce({accessId:id,expiresAt:'2026-12-03T12:00:00.000Z'});
    await act(async()=>fireEvent.click(submit));
    expect(transport).toHaveBeenLastCalledWith(`/platform/companies/${id}/initial-access`,expect.objectContaining({body:{email:'initial@example.test'},success:202}));
    expect(screen.getByRole('status')).toHaveTextContent('La entrega aún no está confirmada');
    expect(screen.queryByLabelText(/contraseña temporal/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Reenviar al correo de acceso registrado'})).toBeDisabled();
  });
  it('login tiene etiquetas, no persiste ni solicita automáticamente y borra contraseña al enviar', async () => {
    const { session, transport } = setup(); const storage = vi.spyOn(Storage.prototype, 'setItem')
    render(<PlatformPanel session={session} />); expect(transport).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    const browser = userEvent.setup(); await browser.type(screen.getByLabelText('Correo de plataforma'), user.email); await browser.type(screen.getByLabelText('Contraseña'), 'SyntheticPassword!')
    await browser.click(screen.getByRole('button', { name: 'Ingresar a plataforma' }))
    expect(await screen.findByText(`Plataforma: ${user.email}`)).toBeInTheDocument(); expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument()
    expect(storage).not.toHaveBeenCalled(); storage.mockRestore()
  })
  it('registro envía campos exactos sin invitación automática, muestra pendiente y separa acciones', async () => {
    const { session, transport } = setup(); await login(session); render(<PlatformPanel session={session} />)
    fireEvent.click(screen.getByRole('button',{name:/Nueva empresa/}));
    const labels = { tradeName: 'Nombre comercial', legalName: 'Razón social', ruc: 'RUC', taxAddress: 'Dirección fiscal', contactEmail: 'Correo empresarial', contactPhone: 'Teléfono empresarial' }
    for (const key of Object.keys(labels) as Array<keyof typeof labels>) fireEvent.change(screen.getByLabelText(labels[key]), { target: { value: input[key] } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Registrar empresa pendiente' })))
    expect(await screen.findByRole('heading', { name: 'Empresa sintética' })).toBeInTheDocument()
    expect(transport.mock.calls.filter(([path]) => path.includes('initial-invitation'))).toHaveLength(0)
    expect(screen.queryByLabelText('Nombre comercial')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:/Nueva empresa/}));expect(screen.getByLabelText('Nombre comercial')).toHaveValue('')
    expect(screen.queryByRole('button', { name: /invitación/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Correo del administrador invitado')).not.toBeInTheDocument()
  })
  it('detalle conserva datos y estado pendiente sin acciones de invitación o activación sustituta', async () => {
    const { session, transport } = setup(); await login(session); await session.selectCompany(id); render(<PlatformPanel session={session} />)
    expect(screen.getByText('Razón sintética')).toBeInTheDocument()
    expect(screen.getByText('Estado: Pendiente de activación')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /invitación|activar empresa/i })).not.toBeInTheDocument()
    expect(transport.mock.calls.some(([path]) => path.includes('invitation'))).toBe(false)
  })
  it('logout limpia vistas de empresa y permite login nuevo sin restauración', async () => {
    const { session } = setup(); await login(session); await session.selectCompany(id); render(<PlatformPanel session={session} />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' })))
    expect(screen.getByLabelText('Contraseña')).toHaveValue(''); expect(screen.queryByText('Razón sintética')).not.toBeInTheDocument()
  })
  it('sin privilegio vigente muestra rechazo sin formulario de empresa', async () => {
    const { session, transport } = setup(); transport.mockResolvedValueOnce({ accessToken: 'e30.e30.synthetic', refreshToken: 'A'.repeat(43), refreshExpiresAt: '2026-12-01T00:00:00.000Z', tokenType: 'Bearer', expiresIn: 900, user }).mockRejectedValueOnce(new PlatformApiError(403, 'FORBIDDEN'))
    render(<PlatformPanel session={session} />); await login(session)
    expect(screen.getByRole('alert')).toHaveTextContent('No tienes permiso vigente de plataforma')
    expect(screen.queryByRole('button', { name: 'Registrar empresa pendiente' })).not.toBeInTheDocument()
  })
  it('listado y selección consultan servidor, error de recurso no conserva detalle anterior', async () => {
    const { session, transport } = setup(); await login(session); render(<PlatformPanel session={session} />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Actualizar listado de empresas' })))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Consultar empresa Empresa sintética' })))
    expect(screen.getByRole('heading', { name: 'Empresa sintética' })).toBeInTheDocument()
    transport.mockRejectedValueOnce(new PlatformApiError(404, 'RESOURCE_NOT_FOUND'))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Actualizar datos de esta empresa' })))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Empresa sintética' })).not.toBeInTheDocument())
  })
  it('edición tiene RUC inmutable y envía solamente el campo cambiado',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);render(<PlatformPanel session={session}/>);transport.mockClear()
    fireEvent.click(screen.getByRole('button',{name:'Editar empresa'}));
    expect(screen.queryByLabelText('Editar RUC')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Editar nombre comercial'),{target:{value:'Nombre actualizado'}})
    transport.mockResolvedValueOnce({...row,tradeName:'Nombre actualizado',updatedAt:'2026-01-01T00:01:00.000Z'})
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Guardar cambios de empresa'})))
    expect(transport.mock.calls[0]?.[1]).toMatchObject({method:'PATCH',body:{tradeName:'Nombre actualizado'}})
  })
  it('suspensión requiere confirmar y explica conservación de datos',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);render(<PlatformPanel session={session}/>);transport.mockClear()
    fireEvent.click(screen.getByRole('button',{name:'Editar empresa'}));
    fireEvent.click(screen.getByRole('button',{name:'Suspender empresa'}));expect(transport).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('sin borrar datos')
    transport.mockResolvedValueOnce({...row,status:'SUSPENDED'})
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio de estado'})))
    expect(screen.getByText('Estado: Suspendida')).toBeInTheDocument();expect(screen.getByRole('button',{name:'Levantar suspensión'})).toBeInTheDocument()
  })
  it('alta de sucursal opcional envía contactos vacíos como null, sin empresa en body',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);render(<PlatformPanel session={session}/>);transport.mockClear()
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Sucursales'})));transport.mockClear();fireEvent.click(screen.getByRole('button',{name:'Nueva sucursal'}));
    fireEvent.change(screen.getByLabelText('Nombre de sucursal'),{target:{value:'Sucursal norte'}});fireEvent.change(screen.getByLabelText('Dirección de sucursal'),{target:{value:'Dirección norte'}})
    transport.mockResolvedValueOnce({id:'22222222-2222-4222-8222-222222222222',companyId:id,name:'Sucursal norte',address:'Dirección norte',email:null,phone:null,createdAt:row.createdAt,updatedAt:row.updatedAt})
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Registrar sucursal'})))
    expect(transport.mock.calls[0]?.[0]).toBe(`/platform/companies/${id}/branches`)
    expect(transport.mock.calls[0]?.[1]).toMatchObject({method:'POST',body:{name:'Sucursal norte',address:'Dirección norte',email:null,phone:null}})
    expect(screen.queryByLabelText('Nombre de sucursal')).not.toBeInTheDocument()
  })
  it('minimal workspace separates the company list from registration and detail forms',async()=>{
    const {session}=setup();await login(session);render(<PlatformPanel session={session}/>);
    expect(screen.getByRole('navigation',{name:'Navegación principal'})).toBeInTheDocument();
    expect(screen.getByRole('table',{name:'Listado de empresas cargadas'})).toBeInTheDocument();
    expect(screen.queryByLabelText('Nombre comercial')).not.toBeInTheDocument();expect(screen.queryByLabelText('Editar nombre comercial')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Nueva empresa'}));expect(screen.getByLabelText('Nombre comercial')).toBeInTheDocument();expect(screen.getByRole('complementary',{name:'Nueva empresa'})).toBeInTheDocument();expect(screen.getByRole('table')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Empresas'}));expect(screen.queryByLabelText('Nombre comercial')).not.toBeInTheDocument();
  })
  it('local search and state filter never issue an API call or claim global results',async()=>{
    const {session,transport}=setup();await login(session);await session.loadCompanies();render(<PlatformPanel session={session}/>);transport.mockClear()
    fireEvent.change(screen.getByRole('searchbox',{name:/Buscar en empresas cargadas/}),{target:{value:row.ruc}});expect(screen.getByRole('button',{name:`Consultar empresa ${row.tradeName}`})).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox',{name:/Filtrar estado/}),{target:{value:'ACTIVE'}});expect(screen.queryByRole('button',{name:`Consultar empresa ${row.tradeName}`})).not.toBeInTheDocument();expect(screen.getByText('No hay coincidencias en las empresas cargadas.')).toBeInTheDocument()
    expect(transport).not.toHaveBeenCalled();expect(screen.getByText(/Los filtros se aplican solo/)).toBeInTheDocument()
  })
  it('search submits the first page if it was not loaded and matches the draft without accents',async()=>{
    const {session,transport}=setup();await login(session);render(<PlatformPanel session={session}/>);transport.mockClear()
    const search=screen.getByRole('searchbox',{name:/Buscar en empresas cargadas/});fireEvent.change(search,{target:{value:'  RAZON   sintetica '}})
    await act(async()=>fireEvent.submit(search.closest('form')!));
    expect(transport).toHaveBeenCalledTimes(1);expect(transport.mock.calls[0]?.[0]).toBe('/platform/companies');expect(screen.getByRole('button',{name:`Consultar empresa ${row.tradeName}`})).toBeInTheDocument()
    transport.mockClear();fireEvent.click(screen.getByRole('button',{name:'Buscar empresas'}));expect(transport).not.toHaveBeenCalled()
  })
  it('registration panel can be cancelled without changing the visible loaded companies',async()=>{
    const {session,transport}=setup();await login(session);await session.loadCompanies();render(<PlatformPanel session={session}/>);transport.mockClear()
    fireEvent.click(screen.getByRole('button',{name:'Nueva empresa'}));fireEvent.change(screen.getByLabelText('Nombre comercial'),{target:{value:'Borrador sintético'}})
    fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));expect(screen.queryByLabelText('Nombre comercial')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:`Consultar empresa ${row.tradeName}`})).toBeInTheDocument();expect(transport).not.toHaveBeenCalled()
  })
  it('detail sections are contextual and opening one does not trigger a write',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);render(<PlatformPanel session={session}/>);transport.mockClear();
    expect(screen.queryByLabelText('Editar nombre comercial')).not.toBeInTheDocument();expect(screen.queryByLabelText('Correo de acceso del administrador')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Editar empresa'}));expect(screen.getByLabelText('Editar nombre comercial')).toHaveValue(input.tradeName);
    fireEvent.click(screen.getByRole('button',{name:'Acceso inicial'}));expect(screen.queryByLabelText('Editar nombre comercial')).not.toBeInTheDocument();expect(screen.getByLabelText('Correo de acceso del administrador')).toBeInTheDocument();
    expect(transport).not.toHaveBeenCalled();
  })
  it('branch form opens explicitly and cancellation does not create a branch',async()=>{
    const {session,transport}=setup();await login(session);await session.selectCompany(id);transport.mockResolvedValueOnce({items:[],nextCursor:null});render(<PlatformPanel session={session}/>);
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Sucursales'})));expect(await screen.findByText('No hay sucursales registradas.')).toBeInTheDocument();transport.mockClear();
    expect(screen.queryByLabelText('Nombre de sucursal')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Nueva sucursal'}));
    fireEvent.change(screen.getByLabelText('Nombre de sucursal'),{target:{value:'Borrador'}});fireEvent.click(screen.getByRole('button',{name:'Cancelar registro de sucursal'}));
    expect(screen.queryByLabelText('Nombre de sucursal')).not.toBeInTheDocument();expect(transport).not.toHaveBeenCalled();
  })
  it('navigation cannot abandon a pending registration and uncertain writes stay blocked',async()=>{
    const {session,transport}=setup();await login(session);render(<PlatformPanel session={session}/>);fireEvent.click(screen.getByRole('button',{name:'Nueva empresa'}));
    for(const [label,value]of Object.entries({'Nombre comercial':input.tradeName,'Razón social':input.legalName,'RUC':input.ruc,'Dirección fiscal':input.taxAddress,'Correo empresarial':input.contactEmail,'Teléfono empresarial':input.contactPhone}))fireEvent.change(screen.getByLabelText(label),{target:{value}});
    let reject!:(error:Error)=>void;transport.mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail}));
    fireEvent.click(screen.getByRole('button',{name:'Registrar empresa pendiente'}));expect(screen.getByRole('button',{name:'Empresas'})).toBeDisabled();
    await act(async()=>reject(new TypeError('network failure')));expect(screen.getByRole('button',{name:'Registrar empresa pendiente'})).toBeDisabled();
    expect(screen.getByText(/Las escrituras están bloqueadas/)).toBeInTheDocument();
  })
})
