import { describe, expect, it } from 'vitest'

import { ConfluenceClient } from '../../../src/import/confluence/confluence-client.js'
import { JiraRequestError, JiraShapeError } from '../../../src/import/jira/jira-errors.js'
import { JiraRequester } from '../../../src/import/jira/jira-request.js'

const SITE = 'https://example.atlassian.net'
const TOKEN = 'secret-token-456'

type Call = { url: string; headers: Record<string, string> }

const harness = (answer: (url: URL) => Response) => {
  const calls: Call[] = []
  const requester = new JiraRequester({
    site: SITE,
    email: 'importer@example.com',
    token: TOKEN,
    requestsPerSecond: 1000,
    service: 'Confluence',
    sleep: () => Promise.resolve(),
    fetchImpl: ((url: URL, init: RequestInit) => {
      calls.push({ url: String(url), headers: init.headers as Record<string, string> })

      return Promise.resolve(answer(url))
    }) as typeof fetch,
  })

  return { client: new ConfluenceClient(requester), calls }
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const space = (id: string, key: string): object => ({
  id,
  key,
  name: 'Nom',
  type: 'global',
  status: 'current',
})

describe('ConfluenceClient : lecture', () => {
  it('suit les curseurs jusqu au bout, dans le même ordre, avec le jeton seulement vers le site', async () => {
    const { client, calls } = harness((url) => {
      const cursor = url.searchParams.get('cursor')
      if (url.searchParams.get('status') === 'archived') {
        return json({ results: [space('9', 'OLD')] })
      }
      if (cursor === null) {
        return json({
          results: [space('1', 'A'), space('2', 'B')],
          _links: { next: '/wiki/api/v2/spaces?status=current&limit=100&cursor=c2' },
        })
      }

      return json({ results: [space('3', 'C')], _links: {} })
    })

    expect((await client.spaces()).map((entry) => entry.key)).toEqual(['A', 'B', 'C', 'OLD'])
    expect(calls).toHaveLength(3)
    expect(calls.every((call) => call.url.startsWith(`${SITE}/wiki/api/v2/spaces`))).toBe(true)
    expect(calls.every((call) => call.headers['Authorization']?.startsWith('Basic '))).toBe(true)
    expect(calls.map((call) => call.url).join('')).not.toContain(TOKEN)
  })

  it('refuse un lien de page suivante hors de l origine du site, sans y envoyer le jeton', async () => {
    const { client, calls } = harness(() =>
      json({
        results: [space('1', 'A')],
        _links: { next: 'https://autre.example.com/wiki/api/v2/spaces?cursor=x' },
      }),
    )

    const failure = await client.spaces().catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(JiraRequestError)
    expect((failure as Error).message).toContain(
      'Confluence request failed (address outside the site origin)',
    )
    expect(calls.every((call) => call.url.startsWith(SITE))).toBe(true)
  })

  it('signale une forme inattendue par son chemin de champ, jamais par sa valeur', async () => {
    const { client } = harness(() =>
      json({
        results: [{ id: '1', key: 'VALEUR-SECRETE', name: 5, type: 'global', status: 'current' }],
      }),
    )

    const failure = await client.spaces().catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(JiraShapeError)
    expect((failure as Error).message).toContain('results.0.name')
    expect((failure as Error).message).not.toContain('VALEUR-SECRETE')
  })

  it('tolère les champs inconnus', async () => {
    const { client } = harness(() =>
      json({ results: [{ ...space('1', 'A'), inconnu: { a: 1 } }], extra: true }),
    )

    expect(await client.spaces()).toHaveLength(2)
  })

  it('traite une restriction illisible (403) comme inconnue, donc fermée, et lit les personnes d une page restreinte', async () => {
    const forbidden = harness(() => new Response(null, { status: 403 }))
    expect(await forbidden.client.restrictions('5')).toEqual({
      state: 'unknown',
      accountIds: [],
      groups: 0,
    })

    const restricted = harness((url) =>
      url.pathname.endsWith('/restriction-state')
        ? json({ state: 'VIEW_RESTRICTED' })
        : json({
            results: [
              { operation: 'read', principal: { principalType: 'user', principalId: 'acc-a' } },
              { operation: 'update', principal: { principalType: 'user', principalId: 'acc-a' } },
              { operation: 'read', principal: { principalType: 'group', principalId: 'g1' } },
            ],
          }),
    )
    expect(await restricted.client.restrictions('5')).toEqual({
      state: 'restricted',
      accountIds: ['acc-a'],
      groups: 1,
    })
  })

  it('range une adresse de téléchargement relative sous /wiki, et refuse une adresse hors du site', async () => {
    const { client, calls } = harness(() => new Response('contenu', { status: 200 }))
    await client.attachment('/download/attachments/1/a.png?version=1')

    expect(calls[0]?.url).toBe(`${SITE}/wiki/download/attachments/1/a.png?version=1`)
    await expect(client.attachment('https://autre.example.com/x')).rejects.toBeInstanceOf(
      JiraRequestError,
    )
  })

  it('un nom d utilisateur inconnu (404) donne null', async () => {
    const { client } = harness(() => new Response(null, { status: 404 }))

    expect(await client.user('acc-x')).toBeNull()
  })
})
