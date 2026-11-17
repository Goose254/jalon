import { describe, expect, it } from 'vitest'

import { JiraClient } from '../../../src/import/jira/jira-client.js'
import { JiraRequestError, JiraShapeError } from '../../../src/import/jira/jira-errors.js'
import { JiraRequester, retryDelay } from '../../../src/import/jira/jira-request.js'

const SITE = 'https://your-site.atlassian.net'

type Call = {
  url: string
  headers: Record<string, string>
  method: string
  redirect: string | undefined
}

const harness = (answers: (Response | Error)[], options: { requestsPerSecond?: number } = {}) => {
  const calls: Call[] = []
  const sleeps: number[] = []
  let clock = 0
  const requester = new JiraRequester({
    site: SITE,
    email: 'importer@example.com',
    token: 'secret-token-123',
    requestsPerSecond: options.requestsPerSecond ?? 1000,
    now: () => clock,
    sleep: (ms) => {
      sleeps.push(ms)
      clock += ms

      return Promise.resolve()
    },
    fetchImpl: ((url: URL, init: RequestInit) => {
      calls.push({
        url: String(url),
        headers: init.headers as Record<string, string>,
        method: String(init.method),
        redirect: init.redirect,
      })
      const answer = answers.shift()
      if (answer === undefined) {
        throw new Error('plus de réponse prévue')
      }
      if (answer instanceof Error) {
        return Promise.reject(answer)
      }

      return Promise.resolve(answer)
    }) as typeof fetch,
  })

  return { requester, calls, sleeps }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

describe('JiraRequester : requêtes de lecture', () => {
  it("n'envoie que des GET, avec l'authentification de base, vers l'origine du site", async () => {
    const { requester, calls } = harness([json({ ok: true })])

    expect(await requester.getJson('/rest/api/3/myself', { startAt: 0, keys: ['A', 'B'] })).toEqual(
      { ok: true },
    )

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ method: 'GET', redirect: 'manual' })
    expect(calls[0]?.url).toBe(`${SITE}/rest/api/3/myself?startAt=0&keys=A&keys=B`)
    expect(calls[0]?.headers['Authorization']).toBe(
      `Basic ${Buffer.from('importer@example.com:secret-token-123').toString('base64')}`,
    )
  })

  it("refuse toute adresse hors de l'origine du site, sans rien envoyer", async () => {
    const { requester, calls } = harness([])

    await expect(requester.getJson('https://autre.example.com/rest/api/3/myself')).rejects.toThrow(
      JiraRequestError,
    )
    await expect(requester.getContent('http://your-site.atlassian.net/file')).rejects.toThrow(
      /outside the site origin/,
    )
    await expect(
      requester.getContent('https://your-site.atlassian.net.autre.example.com/x'),
    ).rejects.toThrow(JiraRequestError)
    expect(calls).toEqual([])
  })

  it('attend Retry-After sur un 429 puis réussit', async () => {
    const { requester, sleeps, calls } = harness([
      new Response(null, { status: 429, headers: { 'retry-after': '3' } }),
      json({ ok: 1 }),
    ])

    expect(await requester.getJson('/rest/api/3/field')).toEqual({ ok: 1 })
    expect(calls).toHaveLength(2)
    expect(sleeps).toContain(3000)
  })

  it('espace les nouveaux essais sur 5xx et sur une erreur réseau, puis abandonne', async () => {
    const ok = harness([new Response(null, { status: 503 }), new Error('reset'), json({ ok: 2 })])
    expect(await ok.requester.getJson('/x')).toEqual({ ok: 2 })
    expect(ok.sleeps.filter((ms) => ms > 0)).toEqual([1000, 2000])

    const failing = harness(Array.from({ length: 10 }, () => new Response(null, { status: 500 })))
    await expect(failing.requester.getJson('/rest/api/3/field')).rejects.toThrow(
      /retries exhausted/,
    )
    expect(failing.calls).toHaveLength(6)
  })

  it("n'insiste pas sur une erreur du client et nomme le chemin sans la requête ni le jeton", async () => {
    const { requester, calls } = harness([
      new Response('{"msg":"contenu secret"}', { status: 401 }),
    ])
    const error = await requester
      .getJson('/rest/api/3/myself', { jql: 'project = "ORC"' })
      .catch((caught: unknown) => caught as Error)

    expect(error).toBeInstanceOf(JiraRequestError)
    expect((error as Error).message).toContain('HTTP 401')
    expect((error as Error).message).toContain('GET /rest/api/3/myself')
    expect((error as Error).message).not.toContain('secret')
    expect((error as Error).message).not.toContain('ORC')
    expect(calls).toHaveLength(1)
  })

  it('plafonne la cadence des requêtes', async () => {
    const { requester, sleeps } = harness([json(1), json(2), json(3)], { requestsPerSecond: 2 })

    await requester.getJson('/a')
    await requester.getJson('/b')
    await requester.getJson('/c')

    expect(sleeps).toEqual([500, 500])
  })

  it('décode le Retry-After et borne l attente exponentielle', () => {
    expect(retryDelay('2', 0)).toBe(2000)
    expect(retryDelay('0', 4)).toBe(0)
    expect(retryDelay('soon', 0)).toBe(1000)
    expect(retryDelay(null, 3)).toBe(8000)
    expect(retryDelay(null, 20)).toBe(60_000)
    expect(retryDelay('9999', 0)).toBe(60_000)
  })
})

describe('JiraRequester : contenu des pièces jointes', () => {
  const redirect = (to: string, status = 303): Response =>
    new Response(null, { status, headers: { location: to } })

  it("suit une redirection vers une adresse HTTPS sans envoyer l'authentification hors du site", async () => {
    const { requester, calls } = harness([
      redirect('https://media.example.com/file?token=abc'),
      new Response('octets'),
    ])

    const response = await requester.getContent(`${SITE}/rest/api/3/attachment/content/9`)

    expect(await response.text()).toBe('octets')
    expect(calls[0]?.headers['Authorization']).toBeDefined()
    expect(calls[1]?.url).toBe('https://media.example.com/file?token=abc')
    expect(calls[1]?.headers['Authorization']).toBeUndefined()
  })

  it("suit une redirection vers le site lui-même avec l'authentification", async () => {
    const { requester, calls } = harness([redirect('/secure/file/9'), new Response('ok')])

    await requester.getContent(`${SITE}/rest/api/3/attachment/content/9`)

    expect(calls[1]?.url).toBe(`${SITE}/secure/file/9`)
    expect(calls[1]?.headers['Authorization']).toBeDefined()
  })

  it('refuse une redirection vers une adresse qui n est pas en HTTPS, ou trop longue', async () => {
    const insecure = harness([redirect('http://media.example.com/file')])
    await expect(insecure.requester.getContent(`${SITE}/x`)).rejects.toThrow(/unsafe redirect/)
    expect(insecure.calls).toHaveLength(1)

    const loop = harness(Array.from({ length: 10 }, () => redirect('/again')))
    await expect(loop.requester.getContent(`${SITE}/x`)).rejects.toThrow(/too many redirects/)
  })

  it('ne suit jamais une redirection sur une réponse JSON', async () => {
    const { requester, calls } = harness([redirect('https://media.example.com/x', 302)])

    await expect(requester.getJson('/rest/api/3/field')).rejects.toThrow(JiraRequestError)
    expect(calls).toHaveLength(1)
  })
})

describe('JiraClient : forme des réponses', () => {
  it("nomme le point d'accès et le champ quand la réponse n'a pas la forme attendue, sans valeur", async () => {
    const { requester } = harness([
      json({ values: [{ id: 1, key: 'ORC', name: 'valeur privée' }] }),
    ])
    const error = await new JiraClient(requester)
      .projects([])
      .catch((caught: unknown) => caught as Error)

    expect(error).toBeInstanceOf(JiraShapeError)
    expect((error as Error).message).toContain('GET /rest/api/3/project/search')
    expect((error as Error).message).toContain('values.0.id')
    expect((error as Error).message).not.toContain('privée')
  })

  it("dit qu'une clé de projet demandée n'a pas été trouvée", async () => {
    const { requester } = harness([
      json({ values: [{ id: '1', key: 'ORC', name: 'Orchard' }], isLast: true }),
    ])

    await expect(new JiraClient(requester).projects(['ORC', 'ZZZ'])).rejects.toThrow(
      /project not found: ZZZ/,
    )
  })

  it("suit la pagination de la recherche par jeton de page jusqu'à la dernière page", async () => {
    const { requester, calls } = harness([
      json({ issues: [{ id: '1', key: 'ORC-1', fields: {} }], nextPageToken: 'abc' }),
      json({ issues: [{ id: '2', key: 'ORC-2', fields: {} }], isLast: true }),
    ])
    const pages: string[][] = []
    for await (const page of new JiraClient(requester).issues('ORC')) {
      pages.push(page.map((issue) => issue.key))
    }

    expect(pages).toEqual([['ORC-1'], ['ORC-2']])
    expect(calls[0]?.url).toContain('/rest/api/3/search/jql?')
    expect(calls[0]?.url).not.toContain('nextPageToken')
    expect(calls[1]?.url).toContain('nextPageToken=abc')
    expect(calls.every((call) => call.method === 'GET')).toBe(true)
  })
})
