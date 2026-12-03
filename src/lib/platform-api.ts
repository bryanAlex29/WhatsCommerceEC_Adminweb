import { getApiBaseUrl } from './api.ts'
import { ContractError } from './platform-contracts.ts'

const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Credenciales inválidas.', ACCESS_TOKEN_EXPIRED: 'La sesión necesita renovarse.',
  UNAUTHENTICATED: 'Inicia sesión nuevamente.', SESSION_EXPIRED: 'La sesión venció. Inicia sesión nuevamente.', SESSION_REVOKED: 'La sesión fue revocada. Inicia sesión nuevamente.', INVALID_REFRESH_TOKEN: 'Inicia sesión nuevamente.',
  FORBIDDEN: 'No tienes permiso vigente de plataforma.', RESOURCE_NOT_FOUND: 'Recurso no disponible.',
  COMPANY_SUSPENDED: 'La empresa está suspendida.', STATE_CONFLICT: 'Operación incompatible con el estado actual. Actualiza la información antes de continuar.',
  RUC_ALREADY_EXISTS: 'Ya existe una empresa con ese RUC. Consulta el listado antes de continuar.',
  INVALID_CURSOR: 'El listado cambió. Vuelve a cargarlo.', RATE_LIMITED: 'Límite excedido. Espera antes de volver a intentar.',
  VALIDATION_ERROR: 'Revisa los campos enviados y sus formatos.', SERVICE_TEMPORARILY_UNAVAILABLE: 'Servicio temporalmente no disponible.',
  INITIAL_COMPANY_STATE:'El acceso inicial solo puede prepararse para una empresa pendiente.',
  INITIAL_ACCESS_EXISTS:'Ya existe un acceso preparado. Usa el reenvío al destinatario registrado.',
  ACCESS_EMAIL_ALREADY_USED:'El correo de acceso ya está utilizado. No se modificó ninguna cuenta.',
}
export class PlatformApiError extends Error {
  readonly status: number; readonly code: string; readonly retryAfter: number | undefined
  constructor(status: number, code: string, retryAfter?: number) {
    super(messages[code] ?? 'No se pudo completar la solicitud.'); this.status = status; this.code = code; this.retryAfter = retryAfter
  }
}
export class PlatformNetworkError extends Error { constructor() { super('No se pudo confirmar la respuesta de la API.') } }
export type RequestOptions = { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; access?: string; signal?: AbortSignal; success?: 200 | 201 | 202 | 204 }
export type PlatformTransport = (path: string, options?: RequestOptions) => Promise<unknown>
export function createPlatformTransport(baseUrl = getApiBaseUrl(import.meta.env?.VITE_API_URL), fetcher: typeof fetch = fetch): PlatformTransport {
  const origin = getApiBaseUrl(baseUrl)
  return async (path, options = {}) => {
    const controller = new AbortController(); const abort = () => controller.abort()
    options.signal?.addEventListener('abort', abort); if (options.signal?.aborted) controller.abort()
    const timeout = setTimeout(abort, 15_000)
    try {
      const response = await fetcher(`${origin}/api${path}`, { method: options.method ?? 'GET', signal: controller.signal, cache: 'no-store', credentials: 'omit',
        headers: { Accept: 'application/json', ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.access ? { Authorization: `Bearer ${options.access}` } : {}) },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      })
      if (!response.ok) {
        let code = ''
        try { const v: unknown = await response.json(); const candidate = (v as { error?: { code?: unknown } } | null)?.error?.code; if (typeof candidate === 'string' && Object.hasOwn(messages, candidate)) code = candidate } catch { /* Never echo remote text. */ }
        const header = response.headers.get('retry-after'); const wait = header && /^\d{1,8}$/.test(header) ? Number(header) : undefined
        throw new PlatformApiError(response.status, code, wait && wait > 0 ? wait : undefined)
      }
      if (response.status !== (options.success ?? 200)) throw new ContractError()
      if (response.status === 204) return undefined
      try { return await response.json() } catch { throw new ContractError() }
    } catch (error) {
      if (error instanceof PlatformApiError || error instanceof ContractError) throw error
      throw new PlatformNetworkError()
    } finally { clearTimeout(timeout); options.signal?.removeEventListener('abort', abort) }
  }
}
