import { describe, expect, it, vi } from 'vitest'
import { createPlatformTransport, PlatformApiError } from './platform-api'

describe('transporte plataforma: fetch simulado, sin cookies ni almacenamiento', () => {
  it('Bearer en cabecera, 201/200/204 exactos y consultas sin body/Content-Type', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ ok: true }, { status: 201 })).mockResolvedValueOnce(Response.json({ ok: true }, { status: 200 })).mockResolvedValueOnce(new Response(null, { status: 204 }))
    const request = createPlatformTransport('http://localhost:3000', fetcher)
    await request('/platform/companies', { method: 'POST', access: 'synthetic-access', body: { synthetic: true }, success: 201 })
    await request('/platform/companies', { access: 'synthetic-access' })
    await request('/auth/logout', { method: 'POST', success: 204, body: { refreshToken: 'A'.repeat(43) } })
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ credentials: 'omit', cache: 'no-store', headers: { Authorization: 'Bearer synthetic-access' } })
    expect(fetcher.mock.calls[1]?.[1]).not.toHaveProperty('body')
    expect(fetcher.mock.calls[1]?.[1]?.headers).not.toHaveProperty('Content-Type')
  })
  it('no reintenta ni filtra diagnóstico remoto y conserva Retry-After seguro', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { code: 'RATE_LIMITED', message: 'private SQL' } }, { status: 429, headers: { 'Retry-After': '60' } }))
    await expect(createPlatformTransport('http://localhost:3000', fetcher)('/platform/companies', { method: 'POST' })).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfter: 60 })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('estado exitoso inesperado y JSON corrupto no confirman escritura', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({}, { status: 200 })).mockResolvedValueOnce(new Response('bad JSON', { status: 201 }))
    const request = createPlatformTransport('http://localhost:3000', fetcher)
    await expect(request('/platform/companies', { method: 'POST', success: 201 })).rejects.toThrow('respuesta de la API')
    await expect(request('/platform/companies', { method: 'POST', success: 201 })).rejects.toThrow('respuesta de la API')
  })
  it('error desconocido se sanitiza', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { code: 'PRIVATE', message: 'private value' } }, { status: 500 }))
    await expect(createPlatformTransport('http://localhost:3000', fetcher)('/platform/companies')).rejects.toEqual(new PlatformApiError(500, ''))
  })
})
