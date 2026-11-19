import { afterEach, describe, expect, it } from 'vitest'

import {
  createAutomation,
  deleteAutomation,
  fetchAutomations,
  updateAutomation,
} from '@/services/gitlab/automations.service'
import {
  createConnection,
  deleteConnection,
  fetchConnections,
  updateConnection,
} from '@/services/gitlab/connections.service'
import {
  createBranch,
  createMergeRequest,
  fetchDevelopment,
} from '@/services/gitlab/development.service'
import {
  createLink,
  deleteLink,
  fetchConnectionChoices,
  fetchDeadEvents,
  fetchLinkHealth,
  fetchLinks,
  reconcileLink,
  replayEvent,
  updateLink,
} from '@/services/gitlab/links.service'
import { AUTOMATION, CONNECTION, DEVELOPMENT, LINK } from '@tests/utils/gitlabFixtures'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'

afterEach(restoreApi)

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, index: number): unknown => {
  const init = (fetchMock.mock.calls as [string, RequestInit][])[index]?.[1]

  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
}

describe('service des connexions', () => {
  it("lit, crée, modifie et supprime sur les routes d'administration", async () => {
    const fetchMock = mockApi({
      'GET /api/admin/integrations/gitlab/connections': () => ({
        body: { connections: [CONNECTION] },
      }),
      'POST /api/admin/integrations/gitlab/connections': () => ({ status: 201, body: CONNECTION }),
      'PATCH /api/admin/integrations/gitlab/connections/k1': () => ({ body: CONNECTION }),
      'DELETE /api/admin/integrations/gitlab/connections/k1': () => ({ status: 204 }),
    })

    expect(await fetchConnections()).toHaveLength(1)
    await createConnection({
      name: 'N',
      baseUrl: 'https://gitlab.example.com',
      token: 'glpat-12345678',
    })
    await updateConnection({ id: 'k1', change: { name: 'Autre' } })
    await deleteConnection('k1')

    expect(callsTo(fetchMock, 'POST /api/admin/integrations/gitlab/connections')).toHaveLength(1)
    expect(bodyOf(fetchMock, 1)).toEqual({
      name: 'N',
      baseUrl: 'https://gitlab.example.com',
      token: 'glpat-12345678',
    })
    // Sans jeton dans le changement, le corps n'en porte pas : le jeton en place est gardé.
    expect(bodyOf(fetchMock, 2)).toEqual({ name: 'Autre' })
  })

  it("n'envoie ni le jeton dans l'adresse ni dans l'en-tête", async () => {
    const fetchMock = mockApi({
      'POST /api/admin/integrations/gitlab/connections': () => ({ status: 201, body: CONNECTION }),
    })

    await createConnection({
      name: 'N',
      baseUrl: 'https://gitlab.example.com',
      token: 'glpat-12345678',
    })

    const [url, init] = (fetchMock.mock.calls as [string, RequestInit][])[0]!
    expect(url).not.toContain('glpat')
    expect(JSON.stringify(init.headers)).not.toContain('glpat')
  })
})

describe('service des liens', () => {
  it('parcourt les routes du projet', async () => {
    const fetchMock = mockApi({
      'GET /api/projects/p1/gitlab/connections': () => ({
        body: { connections: [{ id: 'k1', name: 'N', baseUrl: 'https://gitlab.example.com' }] },
      }),
      'GET /api/projects/p1/gitlab/links': () => ({ body: { links: [LINK] } }),
      'POST /api/projects/p1/gitlab/links': () => ({ status: 201, body: LINK }),
      'PATCH /api/projects/p1/gitlab/links/l1': () => ({ body: LINK }),
      'DELETE /api/projects/p1/gitlab/links/l1': () => ({ body: { hookRemoved: true } }),
      'GET /api/projects/p1/gitlab/links/l1/health': () => ({ body: { state: 'ok' } }),
      'POST /api/projects/p1/gitlab/links/l1/reconcile': () => ({
        body: { mergeRequests: 2, tags: 0, since: null },
      }),
      'GET /api/projects/p1/gitlab/events/dead': () => ({ body: { events: [] } }),
      'POST /api/projects/p1/gitlab/events/e1/replay': () => ({
        body: { id: 'e1', state: 'pending' },
      }),
    })

    expect(await fetchConnectionChoices('p1')).toHaveLength(1)
    expect(await fetchLinks('p1')).toHaveLength(1)
    await createLink('p1', {
      connectionId: 'k1',
      project: 'equipe/portail',
      webhook: true,
      syncReleasesIn: false,
      syncReleasesOut: true,
    })
    await updateLink('p1', { id: 'l1', change: { enabled: false } })
    expect(await deleteLink('p1', 'l1')).toEqual({ hookRemoved: true })
    expect(await fetchLinkHealth('p1', 'l1')).toBe('ok')
    expect(await reconcileLink('p1', 'l1')).toEqual({
      mergeRequests: 2,
      tags: 0,
      branches: 0,
      commits: 0,
      since: null,
    })
    expect(await fetchDeadEvents('p1')).toEqual([])
    await replayEvent('p1', 'e1')

    expect(bodyOf(fetchMock, 2)).toEqual({
      connectionId: 'k1',
      project: 'equipe/portail',
      webhook: true,
      syncReleasesIn: false,
      syncReleasesOut: true,
    })
    expect(bodyOf(fetchMock, 3)).toEqual({ enabled: false })
  })
})

describe('service des automatisations et du développement', () => {
  it('lit, crée, modifie et supprime les règles', async () => {
    const fetchMock = mockApi({
      'GET /api/projects/p1/gitlab/automations': () => ({
        body: { automations: [AUTOMATION], links: [] },
      }),
      'POST /api/projects/p1/gitlab/automations': () => ({ status: 201, body: AUTOMATION }),
      'PATCH /api/projects/p1/gitlab/automations/a1': () => ({ body: AUTOMATION }),
      'DELETE /api/projects/p1/gitlab/automations/a1': () => ({ status: 204 }),
    })

    expect((await fetchAutomations('p1')).automations).toHaveLength(1)
    await createAutomation('p1', {
      linkId: 'l1',
      trigger: 'merge_request_merged',
      targetBranchPattern: null,
      targetStatusId: 's2',
      fromDone: false,
      enabled: true,
    })
    await updateAutomation('p1', { id: 'a1', change: { enabled: false } })
    await deleteAutomation('p1', 'a1')

    expect(bodyOf(fetchMock, 2)).toEqual({ enabled: false })
  })

  it("lit le panneau et crée la branche et la merge request d'un ticket", async () => {
    const fetchMock = mockApi({
      'GET /api/projects/p1/issues/2/development': () => ({ body: DEVELOPMENT }),
      'POST /api/projects/p1/issues/2/development/branches': () => ({
        status: 201,
        body: { branch: { linkId: 'l1', repository: 'r', name: 'b', webUrl: null } },
      }),
      'POST /api/projects/p1/issues/2/development/merge-requests': () => ({
        status: 201,
        body: {
          mergeRequest: {
            linkId: 'l1',
            repository: 'r',
            iid: 3,
            title: 'T',
            state: 'opened',
            sourceBranch: 'b',
            targetBranch: 'main',
            webUrl: null,
          },
        },
      }),
    })

    expect((await fetchDevelopment('p1', 2)).links).toHaveLength(1)
    expect((await createBranch('p1', 2, { name: 'b' })).name).toBe('b')
    expect((await createMergeRequest('p1', 2, { sourceBranch: 'b' })).iid).toBe(3)
    expect(bodyOf(fetchMock, 1)).toEqual({ name: 'b' })
    expect(bodyOf(fetchMock, 2)).toEqual({ sourceBranch: 'b' })
  })
})
