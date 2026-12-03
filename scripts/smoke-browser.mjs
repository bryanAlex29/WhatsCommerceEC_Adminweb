import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright-core'

// Existing Edge only. All API calls are intercepted with synthetic data; no real login/mail/DEV writes.
const executablePath=process.env.BROWSER_EXECUTABLE_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)
if(!executablePath)throw new Error('Configurar BROWSER_EXECUTABLE_PATH con Chromium instalado.')
const output=process.env.SMOKE_SCREENSHOT_DIR
if(output)await mkdir(output,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0}})
let browser
try{
 await server.listen();const address=server.httpServer.address();assert(address&&typeof address==='object')
 browser=await chromium.launch({executablePath,headless:true})
 for(const width of [390,768,1280,1680]){
  const page=await browser.newPage({viewport:{width,height:1000}}),errors=[]
  page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!(message.location().url.endsWith('/api/health')&&message.text().includes('503')))errors.push(message.text())})
  const id='11111111-1111-4111-8111-111111111111'
  const user={id,email:'platform@example.test',platformRole:'PLATFORM_ADMIN'}
  const base={representation:'FULL',id,tradeName:'Empresa demostración',legalName:'Razón social sintética',ruc:'1234567890123',taxAddress:'Dirección sintética',contactEmail:'contact@example.test',contactPhone:'+593999999999',status:'PENDING_ACTIVATION',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'}
  const companies=[base,{...base,id:'22222222-2222-4222-8222-222222222222',tradeName:'Empresa activa sintética',ruc:'1234567890124',status:'ACTIVE'}, {...base,id:'33333333-3333-4333-8333-333333333333',tradeName:'Empresa suspendida sintética',ruc:'1234567890125',status:'SUSPENDED'}]
  let healthy=true,requests=0
  await page.route('**/api/**',async route=>{
   requests++;const path=new URL(route.request().url()).pathname.replace(/^\/api/,'')
   let body,status=200
   if(path==='/health'){status=healthy?200:503;body=healthy?{status:'ok',service:'whatscommerceec-backend'}:{error:'synthetic'}}
   else if(path==='/auth/login')body={accessToken:'e30.e30.synthetic',refreshToken:'A'.repeat(43),refreshExpiresAt:'2027-01-01T00:00:00.000Z',tokenType:'Bearer',expiresIn:900,user}
   else if(path==='/auth/me')body=user
   else if(path==='/auth/logout'){await route.fulfill({status:204});return}
   else if(path==='/platform/companies')body={items:companies,nextCursor:null}
   else if(path===`/platform/companies/${id}`)body=base
   else if(path.endsWith('/branches'))body={items:[],nextCursor:null}
   else throw new Error(`Unexpected synthetic route: ${path}`)
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
  })
  await page.goto(`http://127.0.0.1:${address.port}`)
  await page.getByRole('heading',{name:'Acceso de plataforma'}).waitFor();assert.equal(requests,0)
  const logo=page.getByRole('img',{name:'WhatsCommerce EC'});assert(await logo.evaluate(image=>image.complete&&image.naturalWidth>0))
  const noOverflow=async()=>{
   const layout=await page.evaluate(()=>({width:window.innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right+scrollX>innerWidth+1).slice(0,12).map(e=>({tag:e.tagName,class:e.getAttribute('class'),right:e.getBoundingClientRect().right+scrollX,width:e.getBoundingClientRect().width}))}))
   if(layout.scroll>layout.width&&output)await page.screenshot({path:join(output,`overflow-${width}.png`),fullPage:true})
   assert(layout.scroll<=layout.width,`Page horizontal overflow: ${JSON.stringify(layout)}`)
  }
  await noOverflow()
  if(output)await page.screenshot({path:join(output,`login-${width}.png`),fullPage:true})
  await page.getByText('Conexión y ayuda técnica').click();const check=page.getByRole('button',{name:'Comprobar conexión'})
  await check.focus();await page.keyboard.press('Enter');await page.getByText(/El servidor responde correctamente/).waitFor()
  healthy=false;await check.click();await page.getByText(/No se pudo verificar el servidor/).waitFor()
  await page.getByText('Conexión y ayuda técnica').click()
  await page.getByLabel('Correo de plataforma').fill(user.email);await page.getByLabel('Contraseña',{exact:true}).fill('SyntheticPassword!')
  await page.getByRole('button',{name:'Ingresar a plataforma'}).click()
  const initialSearch=page.getByRole('searchbox',{name:'Buscar en empresas cargadas por nombre o RUC'})
  await initialSearch.fill('RAZON   sintetica');await initialSearch.press('Enter')
  await page.getByRole('button',{name:`Consultar empresa ${base.tradeName}`}).waitFor();await noOverflow()
  if(output)await page.screenshot({path:join(output,`companies-${width}.png`),fullPage:true})
  const search=page.getByRole('searchbox',{name:'Buscar en empresas cargadas por nombre o RUC'})
  await search.fill('1234567890124');assert.equal(await page.getByRole('button',{name:/Consultar empresa/}).count(),1);await search.fill('')
  await page.setViewportSize({width,height:700})
  await page.getByRole('button',{name:'Nueva empresa',exact:true}).click()
  const register=page.getByRole('complementary',{name:'Nueva empresa',exact:true});await register.waitFor()
  assert(await register.evaluate(element=>element===document.activeElement),'Panel must receive focus')
  await noOverflow();if(output)await page.screenshot({path:join(output,`register-${width}.png`),fullPage:true})
  const panelScroll=page.getByRole('region',{name:'Contenido desplazable de nueva empresa'})
  assert(await panelScroll.evaluate(element=>element.scrollHeight>element.clientHeight),'Registration must have its own overflow')
  await panelScroll.scrollIntoViewIfNeeded();const beforeScroll=await page.evaluate(()=>scrollY)
  const box=await panelScroll.boundingBox();assert(box);await page.mouse.move(box.x+box.width-12,Math.min(box.y+box.height/2,650));await page.mouse.wheel(0,800)
  await page.waitForFunction(()=>document.querySelector('[aria-label="Contenido desplazable de nueva empresa"]').scrollTop>0)
  assert.equal(await page.evaluate(()=>scrollY),beforeScroll,'Form scroll must not move the page')
  await panelScroll.evaluate(element=>{element.scrollTop=element.scrollHeight})
  assert(await page.getByRole('button',{name:'Registrar empresa pendiente'}).evaluate(element=>{const parent=element.closest('.panel-content'),a=element.getBoundingClientRect(),b=parent.getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom}),'Submit must be reachable inside the scrolling panel')
  if(output)await page.screenshot({path:join(output,`register-scrolled-${width}.png`),fullPage:true})
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await page.getByLabel('Nombre comercial',{exact:true}).count(),0)
  assert(await page.getByRole('button',{name:'Nueva empresa',exact:true}).evaluate(element=>element===document.activeElement),'Close restores opener focus')
  await page.getByRole('button',{name:`Consultar empresa ${base.tradeName}`}).click()
  await page.getByRole('button',{name:'Editar empresa',exact:true}).click();await page.getByLabel('Editar nombre comercial').waitFor();await noOverflow()
  if(output)await page.screenshot({path:join(output,`edit-${width}.png`),fullPage:true})
  await page.getByRole('button',{name:'Sucursales',exact:true}).click();await page.getByText('No hay sucursales registradas.').waitFor()
  await page.getByRole('button',{name:'Nueva sucursal'}).click();await page.getByLabel('Nombre de sucursal').waitFor();await noOverflow()
  await page.getByRole('button',{name:'Acceso inicial',exact:true}).click();await page.getByLabel('Correo de acceso del administrador').waitFor();await noOverflow()
  if(output)await page.screenshot({path:join(output,`access-${width}.png`),fullPage:true})
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.getByRole('heading',{name:'Acceso de plataforma'}).waitFor()
  assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0})
  assert.deepEqual(errors,[],'Browser errors');await page.close()
  console.log(`OK: Edge ${width}px; synthetic login/list/filter/panel/focus/edit/branches/access/logout; no page overflow or browser errors; no real API calls.`)
 }
}finally{if(browser)await browser.close();await server.close()}
