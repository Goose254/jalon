import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiClientError, apiClient } from '@/services/api/client'

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

describe('apiClient', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const assignMock = vi.fn<(url: string) => void>()

  beforeEach((): void => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('location', { pathname: '/projets', assign: assignMock })
  })

  afterEach((): void => {
    fetchMock.mockReset()
    assignMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('appelle /api avec les cookies de session et les paramètres', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))

    const payload = await apiClient.get('/projets', { params: { page: 2, tri: undefined } })

    expect(payload).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projets?page=2',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    )
  })

  it('sérialise un corps JSON', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await apiClient.post('/projets', { nom: 'Jalon' })

    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.body).toBe('{"nom":"Jalon"}')
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it("envoie l'en-tête CSRF sur toute requête qui modifie l'état, et seulement celles-là", async () => {
    fetchMock.mockImplementation((): Promise<Response> => Promise.resolve(jsonResponse(200, {})))

    await apiClient.get('/x')
    await apiClient.post('/x', {})
    await apiClient.put('/x', {})
    await apiClient.patch('/x', {})
    await apiClient.delete('/x')

    const sent = fetchMock.mock.calls.map(
      ([, init]) => (init?.headers as Record<string, string>)['X-Jalon-CSRF'],
    )
    expect(sent).toEqual([undefined, '1', '1', '1', '1'])
  })

  it('traduit une erreur HTTP sans exposer le message du serveur', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { message: 'Cannot GET /x', error: 'Not Found' }))

    const error: unknown = await apiClient.get('/x').catch((caught: unknown): unknown => caught)

    expect(error).toBeInstanceOf(ApiClientError)
    expect(error).toMatchObject({ status: 404, message: 'La ressource demandée est introuvable.' })
  })

  it('renvoie vers /connexion sur un 401', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, {}))

    await expect(apiClient.get('/moi')).rejects.toMatchObject({ status: 401 })
    expect(assignMock).toHaveBeenCalledWith('/connexion')
  })

  it('ne redirige pas quand la redirection est coupée', async () => {
    fetchMock.mockImplementation((): Promise<Response> => Promise.resolve(jsonResponse(401, {})))

    await expect(apiClient.get('/moi', { redirectOnAuthError: false })).rejects.toBeInstanceOf(
      ApiClientError,
    )

    expect(assignMock).not.toHaveBeenCalled()
  })

  it('ne redirige pas quand on est déjà sur /connexion', async () => {
    fetchMock.mockImplementation((): Promise<Response> => Promise.resolve(jsonResponse(401, {})))
    vi.stubGlobal('location', { pathname: '/connexion', assign: assignMock })

    await expect(apiClient.get('/moi')).rejects.toBeInstanceOf(ApiClientError)

    expect(assignMock).not.toHaveBeenCalled()
  })
})
