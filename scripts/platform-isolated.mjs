/** Disposable web/Nest/PG17/Redis7/Edge integration. No DEV, mail or invitations. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { PlatformSession } from '../src/lib/platform-session.ts'
import { createPlatformTransport } from '../src/lib/platform-api.ts'

const backend = process.env.BACKEND_DIR || fileURLToPath(new URL('../../WhatsCommerceEC_Backend_RecoveryPublish/', import.meta.url))
const requireBackend = createRequire(path.join(backend, 'package.json'))
async function dependency(name) { const module = await import(pathToFileURL(requireBackend.resolve(name)).href); return { ...module.default, ...module } }
const compiled = file => import(pathToFileURL(path.join(backend, 'dist', file)).href)
const prefix = `wc-platform-test-${randomUUID().slice(0, 8)}`
const started = []; const pools = []; const clients = []
const password = randomBytes(32).toString('base64url'); const runtimePassword = randomBytes(32).toString('base64url')
let step = 'setup'; let checks = 0; let app; let redis; let vite; let browser
const testPort = Number(process.env.PLATFORM_TEST_PORT || '5179')
assert.ok(Number.isInteger(testPort) && testPort > 0 && testPort <= 65535)
const origin = `http://localhost:${testPort}`
const check = (condition, label) => { step = label; assert.ok(condition); checks++ }
const docker = args => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: { ...process.env, POSTGRES_PASSWORD: password } }).trim()
function container(suffix, image, port, extra = []) {
  const name = `${prefix}-${suffix}`
  docker(['run', '--rm', '-d', '--name', name, '-p', `127.0.0.1::${port}`, ...extra, image]); started.push(name)
  const binding = /^127\.0\.0\.1:(\d+)$/.exec(docker(['port', name, `${port}/tcp`])); assert.ok(binding); return Number(binding[1])
}
try {
  assert.equal(process.argv.length, 2) // The removed Mailpit/mobile invitation mode must not run.
  process.env.NODE_ENV = 'test'
  check(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT && !process.env.DOCKER_TLS_VERIFY && !process.env.DOCKER_CERT_PATH, 'local_docker_only')
  const context = JSON.parse(docker(['context', 'inspect']))
  check(context.length === 1 && /^(npipe:\/\/\/|unix:\/\/\/)/.test(context[0]?.Endpoints?.docker?.Host ?? ''), 'local_docker_context')
  await dependency('reflect-metadata')
  const { Pool } = await dependency('pg'); const { PrismaPg } = await dependency('@prisma/adapter-pg'); const { Redis } = await dependency('ioredis')
  const { Test } = await dependency('@nestjs/testing'); const { ConfigService } = await dependency('@nestjs/config')
  const { PrismaClient } = await compiled('generated/prisma/client.js')
  const { hashPassword, AccessTokens } = await compiled('modules/auth/crypto.js')
  const { CompanyCursor } = await compiled('modules/auth/cursor.js')
  const { PrismaIdentityPort } = await compiled('modules/auth/persistence/adapters.js')
  const { AuthService } = await compiled('modules/auth/auth.service.js'); const { RedisRateLimits } = await compiled('modules/auth/rate-limit.js')
  const { AuthRuntime } = await compiled('modules/auth/runtime.js')
  const { CompaniesModule } = await compiled('modules/companies/companies.module.js'); const { CompaniesRuntime } = await compiled('modules/companies/runtime.js')
  const { PrismaCompaniesPort } = await compiled('modules/companies/persistence.js')
  const { configureApp } = await compiled('configure-app.js')
  step = 'new_postgres'; const pgPort = container('pg', 'postgres:17-alpine', 5432, ['-e', 'POSTGRES_PASSWORD'])
  step = 'new_redis'; const redisPort = container('redis', 'redis:7-alpine', 6379)
  const options = { host: '127.0.0.1', port: pgPort, database: 'postgres', connectionTimeoutMillis: 1000, statement_timeout: 4000, query_timeout: 5000 }
  const admin = new Pool({ ...options, user: 'postgres', password, max: 2 }); pools.push(admin)
  step = 'postgres_ready'; let ready = false
  for (let n = 0; n < 60; n++) { try { await admin.query('SELECT 1'); ready = true; break } catch { await delay(250) } }
  assert.ok(ready)
  for (const file of ['000_roles.sql', '001_schema.sql', '002_constraints.sql', '003_rls.sql', '004_auth_context.sql', '005_password_recovery.sql', '006_companies.sql', '008_recovery_steps.sql']) {
    step = `apply_${file}`; await admin.query(readFileSync(path.join(backend, 'prisma/sql', file), 'utf8'))
  }
  for (const role of ['wc_identity', 'wc_tenant', 'wc_platform']) await admin.query(`ALTER ROLE ${role} LOGIN PASSWORD '${runtimePassword}'`)
  function client(role) {
    const pool = new Pool({ ...options, user: role, password: runtimePassword, max: 3 }); pools.push(pool)
    const instance = new PrismaClient({ adapter: new PrismaPg(pool, { schema: 'app_private', onConnectionError: () => {}, onPoolError: () => {} }), log: [], errorFormat: 'minimal' }); clients.push(instance); return instance
  }
  const identity = client('wc_identity'); const tenant = client('wc_tenant'); const platform = client('wc_platform')
  redis = new Redis(`redis://127.0.0.1:${redisPort}`, { lazyConnect: true, connectTimeout: 3000, commandTimeout: 3000, maxRetriesPerRequest: 0, enableOfflineQueue: false }); redis.on('error', () => {}); await redis.connect()
  const limits = new RedisRateLimits({ eval: (script, key, args) => redis.eval(script, 1, key, ...args) }, randomBytes(32))
  const companies = new PrismaCompaniesPort(platform, tenant, randomBytes(32))
  const secret = 'SyntheticPlatformPassword!'; const phc = await hashPassword(secret); const platformId = randomUUID()
  await admin.query('INSERT INTO app_private.app_user(id,email_normalized,password_hash) VALUES($1,$2,$3)', [platformId, 'platform@example.test', phc])
  await admin.query('INSERT INTO app_private.platform_admin(user_id) VALUES($1)', [platformId])
  const identityPort = new PrismaIdentityPort(identity, new CompanyCursor(randomBytes(32)))
  const auth = new AuthService(identityPort, limits, new AccessTokens(randomBytes(32)), phc)
  const module = await Test.createTestingModule({ imports: [CompaniesModule], providers: [{ provide: ConfigService, useValue: new ConfigService({ AUTH_ENABLED: true, CORS_ORIGINS: [origin] }) }] })
    .overrideProvider(AuthRuntime).useValue({ ready: async () => ({ service: auth, identity: identityPort }) })
    .overrideProvider(CompaniesRuntime).useValue({ ready: async () => companies }).compile()
  app = module.createNestApplication({ logger: false, bodyParser: false }); configureApp(app); await app.listen(0, '127.0.0.1'); const api = await app.getUrl()
  const session = new PlatformSession(createPlatformTransport(api))
  step = 'web_client_real_login'; await session.login('platform@example.test', secret)
  check(session.getSnapshot().user?.id === platformId, 'platform_login_me_real')
  const input = { tradeName: 'Synthetic client company', legalName: 'Synthetic Legal', ruc: '7500000000001', taxAddress: 'Synthetic Address', contactEmail: 'contact@example.test', contactPhone: '+593999999999' }
  await session.register(input); const selected = session.getSnapshot().selected
  check(selected?.status === 'PENDING_ACTIVATION', 'registration_http201_pending')
  check((await admin.query('SELECT count(*)::int n FROM app_private.invitation')).rows[0].n === 0, 'legacy_tables_preserved_no_invitation')
  check((await admin.query('SELECT count(*)::int n FROM app_private.app_user')).rows[0].n === 1, 'registration_no_new_user')
  check((await admin.query('SELECT count(*)::int n FROM app_private.membership')).rows[0].n === 0, 'registration_no_membership')
  check(!('invite' in session) && !('receipt' in session.getSnapshot()), 'retired_client_contract')
  await session.updateCompany({ tradeName: 'Synthetic updated client company' })
  check(session.getSnapshot().selected?.tradeName === 'Synthetic updated client company' && session.getSnapshot().selected?.ruc === input.ruc, 'company_patch_preserves_ruc')
  await session.saveBranch({ name: 'Synthetic branch', address: 'Synthetic address', email: 'branch@example.test', phone: '+593999999999' })
  check(session.getSnapshot().outcome === 'success', 'branch_creation201')
  await session.loadBranches(); const savedBranch = session.getSnapshot().branches[0]
  check(savedBranch?.companyId === selected.id, 'branch_list_context')
  await session.saveBranch({ name: 'Synthetic updated branch', address: 'Synthetic address', email: null, phone: null }, savedBranch.id)
  await session.loadBranches()
  check(session.getSnapshot().branches[0]?.name === 'Synthetic updated branch' && session.getSnapshot().branches[0]?.email === null && session.getSnapshot().branches[0]?.phone === null, 'branch_patch_optional_null')
  await session.changeCompanyStatus('suspend'); check(session.getSnapshot().selected?.status === 'SUSPENDED', 'suspend200')
  await session.changeCompanyStatus('reactivate'); check(session.getSnapshot().selected?.status === 'PENDING_ACTIVATION', 'reactivate_does_not_activate_pending')
  for (const route of ['/auth/invitations/accept-new', '/auth/invitations/accept', `/platform/companies/${selected.id}/initial-invitation`, `/platform/companies/${selected.id}/initial-invitation/resend`]) {
    const response = await fetch(`${api}/api${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    check(response.status === 404, 'retired_route_404')
  }
  await session.loadCompanies(); check(session.getSnapshot().companies.some(c => c.id === selected.id), 'authorized_platform_list')
  check(!JSON.stringify(session.getSnapshot()).includes('accessToken') && !JSON.stringify(session.getSnapshot()).includes('refreshToken'), 'snapshot_no_credentials')
  await session.logout(); check(session.getSnapshot().user === null && session.getSnapshot().companies.length === 0, 'web_logout_clears_memory')
  const executablePath = process.env.BROWSER_EXECUTABLE_PATH || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined)
  assert.ok(executablePath)
  step = 'real_browser'; vite = await createServer({ envDir: false, define: { 'import.meta.env.VITE_API_URL': JSON.stringify(api) }, server: { host: 'localhost', port: testPort, strictPort: true } }); await vite.listen()
  browser = await chromium.launch({ executablePath, headless: true }); const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } }); const pageErrors = []
  page.on('pageerror', () => pageErrors.push('PAGE_ERROR'))
  await page.goto(origin); await page.getByLabel('Correo de plataforma').fill('platform@example.test'); await page.getByLabel('Contraseña', { exact: true }).fill(secret)
  await page.getByRole('button', { name: 'Ingresar a plataforma' }).click(); await page.getByRole('button', { name: 'Registrar empresa pendiente' }).waitFor()
  check(await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0 && document.cookie === ''), 'browser_no_storage_cookies')
  step='browser_registration';
  for (const [label, value] of Object.entries({ 'Nombre comercial': 'Synthetic browser company', 'Razón social': 'Synthetic Browser Legal', RUC: '7500000000002', 'Dirección fiscal': 'Synthetic Address', 'Correo empresarial': 'browser@example.test', 'Teléfono empresarial': '+593999999999' })) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Registrar empresa pendiente' }).click(); await page.getByRole('heading', { name: 'Synthetic browser company', exact: true }).waitFor()
  check(await page.getByLabel('Nombre comercial', {exact:true}).inputValue() === '', 'browser_registration_form_cleared')
  check(await page.getByRole('button', { name: /invitación/i }).count() === 0, 'browser_no_invitation_actions')
  step='browser_company_edit';await page.getByLabel('Editar nombre comercial').fill('Synthetic edited browser company')
  await page.getByRole('button', { name: 'Guardar cambios de empresa' }).click(); await page.getByRole('heading', { name: 'Synthetic edited browser company', exact: true }).waitFor()
  check(await page.getByLabel('Editar RUC').count() === 0, 'browser_ruc_immutable')
  step='browser_branch_create';await page.getByLabel('Nombre de sucursal').fill('Synthetic browser branch'); await page.getByLabel('Dirección de sucursal').fill('Synthetic branch address')
  await page.getByRole('button', { name: 'Registrar sucursal', exact: true }).click(); await page.getByText('Sucursal registrada. Actualiza el listado de sucursales para consultarla.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Actualizar sucursales' }).click(); await page.getByRole('button', { name: 'Editar sucursal Synthetic browser branch' }).waitFor()
  check(true, 'browser_branch_registration_list')
  await page.getByRole('button', { name: 'Suspender empresa', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar cambio de estado' }).click(); await page.getByText('Estado: Suspendida', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Levantar suspensión', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar cambio de estado' }).click(); await page.getByText('Estado: Pendiente de activación', { exact: true }).waitFor()
  check(true, 'browser_confirmed_status_changes_preserve_pending')
  await page.getByRole('button', { name: 'Actualizar datos de esta empresa' }).click(); await page.getByText('Estado: Pendiente de activación', { exact: true }).waitFor()
  check((await admin.query('SELECT count(*)::int n FROM app_private.company WHERE activated_at IS NOT NULL')).rows[0].n === 0, 'registration_does_not_activate')
  for (const width of [1280, 390]) { await page.setViewportSize({ width, height: 1000 }); check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `browser_responsive_${width}`) }
  await page.reload(); await page.getByLabel('Contraseña', { exact: true }).waitFor(); check(await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).count() === 0, 'reload_requires_login')
  check(pageErrors.length === 0, 'browser_no_javascript_error')
  console.log(`ADMINWEB_PLATFORM_ISOLATED_OK checks=${checks}; real Nest/PG17/Redis7/Edge; no DEV, mail or native mobile.`)
} catch (error) {
  const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'unknown'
  console.error(`ADMINWEB_PLATFORM_ISOLATED_FAILED step=${step} code=${code}; no private diagnostics.`); process.exitCode = 1
} finally {
  const closed = await Promise.allSettled([browser?.close(), vite?.close(), app?.close()])
  if (closed.some(result => result.status === 'rejected')) { console.error('PLATFORM_TEST_RESOURCE_CLOSE_FAILED'); process.exitCode = 1 }
  redis?.disconnect()
  await Promise.allSettled(clients.map(c => c.$disconnect())); await Promise.allSettled(pools.map(p => p.end()))
  for (const name of started.reverse()) { try { docker(['stop', '--timeout', '2', name]) } catch { console.error('PLATFORM_TEST_CLEANUP_FAILED'); process.exitCode = 1 } }
}
