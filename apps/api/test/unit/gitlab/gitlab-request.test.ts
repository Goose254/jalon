import type { LookupFunction } from 'node:net'

import { describe, expect, it, vi } from 'vitest'

import { GitlabRequestError } from '../../../src/gitlab/client/gitlab-errors.js'
import { GitlabRequester } from '../../../src/gitlab/client/gitlab-request.js'

const TOKEN = 'glpat-unit-test-token'
const OPEN = { requireHttps: false, allowPrivateNetworks: true }

const reply = (
  status: number,
  body: unknown = {},
  headers: Record<string, string> = {},
): Response => new Response(status === 204 ? null : JSON.stringify(body), { status, headers })

const requester = (fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) =>
  new GitlabRequester({
    baseUrl: 'http://127.0.0.1:9',
    token: TOKEN,
    policy: OPEN,
    fetchImpl,
    sleep: () => Promise.resolve(),
    requestsPerSecond: 1000,
    ...extra,
  })

describe('requêtes vers GitLab', () => {
  it('envoie le jeton dans PRIVATE-TOKEN à l origine de la connexion, avec le préfixe de chemin éventuel', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(200, { id: 1 }))
    const sub = requester(fetchImpl as never, { baseUrl: 'http://127.0.0.1:9/gitlab/' })

    await sub.json('GET', '/user')

    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit]
    expect(url.href).toBe('http://127.0.0.1:9/gitlab/api/v4/user')
    expect((init.headers as Record<string, string>)['PRIVATE-TOKEN']).toBe(TOKEN)
    expect(init.redirect).toBe('manual')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('ne suit aucune redirection : une réponse 3xx est refusée sans jamais joindre l autre adresse', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(reply(302, {}, { location: 'https://elsewhere.example.com/steal' }))

    await expect(requester(fetchImpl as never).json('GET', '/user')).rejects.toMatchObject({
      failure: 'unsafe',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('reste sur l origine de la connexion quelle que soit la forme du chemin, et refuse le http en production', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(reply(200, {})))
    const sub = requester(fetchImpl as never)
    for (const path of [
      '//elsewhere.example.com/x',
      '@elsewhere.example.com',
      '/..//..//x',
      'https://elsewhere.example.com',
    ]) {
      await sub.json('GET', path)
    }

    for (const [url] of fetchImpl.mock.calls as [URL][]) {
      expect(url.origin).toBe('http://127.0.0.1:9')
    }
    const secure = new GitlabRequester({
      baseUrl: 'http://gitlab.example.com',
      token: TOKEN,
      policy: { requireHttps: true, allowPrivateNetworks: false },
      fetchImpl: fetchImpl as never,
    })
    fetchImpl.mockClear()
    await expect(secure.json('GET', '/user')).rejects.toMatchObject({ failure: 'unsafe' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejoue une lecture sur 429 et 5xx en suivant Retry-After, puis abandonne', async () => {
    const sleeps: number[] = []
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(429, {}, { 'retry-after': '2' }))
      .mockResolvedValueOnce(reply(503))
      .mockResolvedValueOnce(reply(200, { ok: true }))
    const sub = requester(fetchImpl as never, {
      sleep: (ms: number) => Promise.resolve(void sleeps.push(ms)),
    })

    expect(await sub.json('GET', '/user')).toEqual({ ok: true })
    expect(sleeps).toContain(2000)

    const failing = vi.fn().mockResolvedValue(reply(500))
    await expect(requester(failing as never).json('GET', '/user')).rejects.toMatchObject({
      failure: 'server_error',
    })
    expect(failing).toHaveBeenCalledTimes(4)
  })

  it('ne rejoue une écriture que sur 429', async () => {
    const serverError = vi.fn().mockResolvedValue(reply(500))
    await expect(
      requester(serverError as never).json('POST', '/x', { body: {} }),
    ).rejects.toBeInstanceOf(GitlabRequestError)
    expect(serverError).toHaveBeenCalledTimes(1)

    const throttled = vi
      .fn()
      .mockResolvedValueOnce(reply(429))
      .mockResolvedValueOnce(reply(201, { id: 3 }))
    expect(await requester(throttled as never).json('POST', '/x', { body: {} })).toEqual({ id: 3 })
    expect(throttled).toHaveBeenCalledTimes(2)
  })

  it('traite une coupure comme une erreur de serveur et n écrit jamais le jeton dans une erreur', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error(`boom ${TOKEN}`))
    const error = await requester(fetchImpl as never)
      .json('GET', '/user')
      .catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(GitlabRequestError)
    expect((error as GitlabRequestError).failure).toBe('unreachable')
    expect(String((error as Error).message)).not.toContain(TOKEN)
    expect(JSON.stringify(error)).not.toContain(TOKEN)
  })

  it('distingue une réponse vide, un JSON illisible et une réponse démesurée', async () => {
    expect(
      await requester(vi.fn().mockResolvedValue(reply(204)) as never).json('DELETE', '/x'),
    ).toBeNull()
    const garbled = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(requester(garbled as never).json('GET', '/x')).rejects.toBeInstanceOf(
      GitlabRequestError,
    )
    const huge = vi
      .fn()
      .mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'content-length': String(9 * 1024 * 1024) } }),
      )
    await expect(requester(huge as never).json('GET', '/x')).rejects.toBeInstanceOf(
      GitlabRequestError,
    )
  })

  it('refuse en production un nom qui se résout en adresse privée au moment de la connexion', async () => {
    const lookup = ((_host, options, callback) => {
      if ((options as { all?: boolean }).all === true) {
        callback(null, [{ address: '::ffff:a00:1', family: 6 }])
      } else {
        callback(null, '::ffff:a00:1', 6)
      }
    }) as LookupFunction
    const sub = new GitlabRequester({
      baseUrl: 'https://gitlab.example.com',
      token: TOKEN,
      policy: { requireHttps: true, allowPrivateNetworks: false },
      lookup,
      sleep: () => Promise.resolve(),
    })

    await expect(sub.json('GET', '/user')).rejects.toMatchObject({ failure: 'unsafe' })
  })
})
