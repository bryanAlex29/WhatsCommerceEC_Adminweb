// DERCAS §16 and shared approved detailed API contract; no new fields/permissions.
export type User = { id: string; email: string; platformRole: 'PLATFORM_ADMIN' | null }
export type Tokens = { accessToken: string; refreshToken: string; refreshExpiresAt: string; tokenType: 'Bearer'; expiresIn: 900; user: User }
export type Company = { representation: 'FULL'; id: string; tradeName: string; legalName: string; ruc: string; taxAddress: string; contactEmail: string; contactPhone: string; status: 'ACTIVE' | 'PENDING_ACTIVATION' | 'SUSPENDED'; createdAt: string; updatedAt: string }
export type CompanyInput = Pick<Company, 'tradeName' | 'legalName' | 'ruc' | 'taxAddress' | 'contactEmail' | 'contactPhone'>
export type CompanyPatch = Partial<Omit<CompanyInput,'ruc'>>
export type Branch = {id:string;companyId:string;name:string;address:string;email:string|null;phone:string|null;createdAt:string;updatedAt:string}
export type BranchInput = Pick<Branch,'name'|'address'|'email'|'phone'>
export type BranchPage = {items:Branch[];nextCursor:string|null}
export type Page = { items: Company[]; nextCursor: string | null }
export class ContractError extends Error { constructor() { super('La respuesta de la API no es válida. No se pudo confirmar la operación.') } }
function requireValue(value: unknown): asserts value { if (!value) throw new ContractError() }
export function object(value: unknown, keys: string[]): Record<string, unknown> {
  requireValue(value && typeof value === 'object' && !Array.isArray(value))
  const v = value as Record<string, unknown>
  requireValue(Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))); return v
}
export function text(value: unknown, max: number): string {
  requireValue(typeof value === 'string' && value.trim() === value && value.length > 0 && [...value].length <= max && !/[\p{Cc}\p{Cs}]/u.test(value)); return value as string
}
export function uuid(value: unknown): string { const v = text(value, 36); requireValue(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)); return v }
function date(value: unknown): string {
  const v = text(value, 24); requireValue(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v); return v
}
export function initialAccessReceipt(value: unknown): { accessId:string; expiresAt:string } {
  const v = object(value,['accessId','expiresAt']); return { accessId:uuid(v.accessId),expiresAt:date(v.expiresAt) }
}
export function email(value: unknown): string {
  const v = text(value, 1024); const [local, domain, extra] = v.split('@')
  requireValue(local && domain && extra === undefined && /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') && !/[\s/:?#\\%[\]]/u.test(domain))
  let ascii: string
  try { ascii = new URL(`http://${domain}`).hostname } catch { throw new ContractError() }
  requireValue(ascii && ascii.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) && `${local}@${ascii}`.length <= 254)
  return v // Server is the final authority for canonical ASCII/IDNA and uniqueness.
}
export function user(value: unknown): User {
  const v = object(value, ['id', 'email', 'platformRole']); requireValue(v.platformRole === null || v.platformRole === 'PLATFORM_ADMIN')
  return { id: uuid(v.id), email: email(v.email), platformRole: v.platformRole as User['platformRole'] }
}
export function tokens(value: unknown): Tokens {
  const v = object(value, ['accessToken', 'refreshToken', 'refreshExpiresAt', 'tokenType', 'expiresIn', 'user'])
  const access = text(v.accessToken, 4096); const refresh = text(v.refreshToken, 43)
  requireValue(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access) && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(refresh) && v.tokenType === 'Bearer' && v.expiresIn === 900)
  return { accessToken: access, refreshToken: refresh, refreshExpiresAt: date(v.refreshExpiresAt), tokenType: 'Bearer', expiresIn: 900, user: user(v.user) }
}
const inputKeys = ['tradeName', 'legalName', 'ruc', 'taxAddress', 'contactEmail', 'contactPhone']
export function companyInput(value: unknown): CompanyInput {
  const v = object(value, inputKeys)
  const result = { tradeName: text(v.tradeName, 150), legalName: text(v.legalName, 250), ruc: text(v.ruc, 13), taxAddress: text(v.taxAddress, 300), contactEmail: email(v.contactEmail), contactPhone: text(v.contactPhone, 16) }
  requireValue(/^[0-9]{13}$/.test(result.ruc) && /^\+[0-9]{8,15}$/.test(result.contactPhone)); return result
}
export function company(value: unknown): Company {
  const v = object(value, ['representation', 'id', ...inputKeys, 'status', 'createdAt', 'updatedAt'])
  requireValue(v.representation === 'FULL' && ['ACTIVE', 'PENDING_ACTIVATION', 'SUSPENDED'].includes(v.status as string))
  const input = Object.fromEntries(inputKeys.map(k => [k, v[k]]))
  return { ...companyInput(input), representation: 'FULL', id: uuid(v.id), status: v.status as Company['status'], createdAt: date(v.createdAt), updatedAt: date(v.updatedAt) }
}
export function companyPatch(value:unknown):CompanyPatch {
  requireValue(value && typeof value==='object' && !Array.isArray(value))
  const v=value as Record<string,unknown>;const keys=Object.keys(v)
  requireValue(keys.length>0 && keys.every(k=>inputKeys.includes(k) && k!=='ruc'))
  const result:CompanyPatch={}
  for(const key of ['tradeName','legalName','taxAddress','contactEmail','contactPhone'] as const) if(key in v) {
    result[key]=key==='contactEmail'?email(v[key]):text(v[key],key==='tradeName'?150:key==='legalName'?250:key==='taxAddress'?300:16)
    if(key==='contactPhone')requireValue(/^\+[0-9]{8,15}$/.test(result[key]))
  }
  return result
}
export function branchInput(value:unknown):BranchInput {
  const v=object(value,['name','address','email','phone'])
  const result={name:text(v.name,150),address:text(v.address,300),email:v.email===null?null:email(v.email),phone:v.phone===null?null:text(v.phone,16)}
  requireValue(result.phone===null||/^\+[0-9]{8,15}$/.test(result.phone));return result
}
export function branch(value:unknown):Branch {
  const v=object(value,['id','companyId','name','address','email','phone','createdAt','updatedAt'])
  return {...branchInput({name:v.name,address:v.address,email:v.email,phone:v.phone}),id:uuid(v.id),companyId:uuid(v.companyId),createdAt:date(v.createdAt),updatedAt:date(v.updatedAt)}
}
export function branchPage(value:unknown,companyId:string):BranchPage {
  const v=object(value,['items','nextCursor']);requireValue(Array.isArray(v.items)&&v.items.length<=20)
  requireValue(v.nextCursor===null||(typeof v.nextCursor==='string'&&/^[\x21-\x7e]{1,2048}$/.test(v.nextCursor)))
  const items=(v.items as unknown[]).map(branch);requireValue(items.every(item=>item.companyId===companyId)&&new Set(items.map(item=>item.id)).size===items.length)
  return{items,nextCursor:v.nextCursor as string|null}
}
export function page(value: unknown): Page {
  const v = object(value, ['items', 'nextCursor']); requireValue(Array.isArray(v.items) && v.items.length <= 20)
  requireValue(v.nextCursor === null || (typeof v.nextCursor === 'string' && /^[\x21-\x7e]{1,2048}$/.test(v.nextCursor)))
  const items = (v.items as unknown[]).map(company); requireValue(new Set(items.map(c => c.id)).size === items.length)
  return { items, nextCursor: v.nextCursor as string | null }
}
