import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { SecretBoxService } from '../../src/crypto/secret-box.service.js'
import { captureLogs } from '../support/accounts.js'
import { FAKE_BOT, FAKE_TOKEN } from '../support/fake-gitlab/fake-gitlab.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'

const PATH = '/api/admin/integrations/gitlab/connections'

describe('GitLab : connexions de l instance', () => {
  let h: GitlabHarness

  beforeAll(async () => {
    h = await startGitlabHarness('GLC')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const create = (body: Record<string, unknown> = {}) =>
    send(h.context, h.instanceAdmin, 'post', PATH, {
      name: 'suite-gitlab',
      baseUrl: h.fake.origin,
      token: FAKE_TOKEN,
      ...body,
    })

  it('vérifie auprès de GitLab, garde le robot et ne montre le jeton que par ses quatre derniers caractères', async () => {
    const created = await create()

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: 'suite-gitlab',
      baseUrl: h.fake.origin,
      tokenHint: FAKE_TOKEN.slice(-4),
      scopes: ['api'],
      bot: FAKE_BOT,
      linkCount: 0,
    })
    expect(created.body.tokenExpiresAt).toBe('2027-01-31T00:00:00.000Z')
    expect(JSON.stringify(created.body)).not.toContain(FAKE_TOKEN)
    const listed = await send(h.context, h.instanceAdmin, 'get', PATH)
    expect(JSON.stringify(listed.body)).not.toContain(FAKE_TOKEN)
    // Le jeton est chiffré au repos, et le déchiffrement redonne la valeur envoyée.
    const row = await h.context.prisma.gitlabConnection.findFirstOrThrow({
      where: { name: 'suite-gitlab' },
    })
    expect(row.tokenSealed).not.toContain(FAKE_TOKEN)
    expect(h.context.app.get(SecretBoxService).open(row.tokenSealed)).toBe(FAKE_TOKEN)
  })

  it('envoie le jeton dans PRIVATE-TOKEN, à l origine de la connexion seulement, et ne le journalise pas', async () => {
    const lines = await captureLogs(async () => {
      await create()
    })

    expect(h.fake.requests.length).toBeGreaterThan(0)
    for (const seen of h.fake.requests) {
      expect(seen.token).toBe(FAKE_TOKEN)
      expect(seen.path.startsWith('/api/v4/')).toBe(true)
    }
    expect(lines).not.toContain(FAKE_TOKEN)
    const audit = await h.context.prisma.auditEvent.findMany({
      where: { action: { startsWith: 'integration.connection_' } },
    })
    expect(JSON.stringify(audit)).not.toContain(FAKE_TOKEN)
    expect(audit.map((event) => event.action)).toContain('integration.connection_created')
  })

  it('refuse un jeton rejeté (502), une portée absente (400) et une adresse invalide (400), sans rien créer', async () => {
    expect((await create({ token: 'glpat-wrong-token-1234' })).body).toMatchObject({
      statusCode: 502,
      reason: 'gitlab_token_rejected',
    })
    h.fake.tokenScopes = ['read_api']
    expect((await create()).body).toMatchObject({ statusCode: 400, reason: 'token_scope_missing' })
    h.fake.tokenScopes = ['api']
    expect((await create({ baseUrl: 'ftp://gitlab.example.com' })).body).toMatchObject({
      statusCode: 400,
      reason: 'address_invalid',
    })
    expect(await h.context.prisma.gitlabConnection.count({ where: { name: 'suite-gitlab' } })).toBe(
      0,
    )
  })

  it('accepte une version de GitLab qui ne donne pas les portées du jeton', async () => {
    h.fake.exposesTokenInfo = false
    const created = await create()

    expect(created.status).toBe(201)
    expect(created.body.scopes).toBeNull()
    expect(created.body.tokenExpiresAt).toBeNull()
  })

  it('change le jeton après vérification, et refuse de changer l adresse ou de supprimer une connexion reliée', async () => {
    const created = await create()
    const id = created.body.id as string
    const bad = await send(h.context, h.instanceAdmin, 'patch', `${PATH}/${id}`, {
      token: 'glpat-wrong-token-1234',
    })
    expect(bad.status).toBe(502)
    const renamed = await send(h.context, h.instanceAdmin, 'patch', `${PATH}/${id}`, {
      name: 'suite-renamed',
    })
    expect(renamed.body.name).toBe('suite-renamed')

    await h.link(id)
    const moved = await send(h.context, h.instanceAdmin, 'patch', `${PATH}/${id}`, {
      baseUrl: 'http://127.0.0.1:9',
    })
    expect(moved.body).toMatchObject({ statusCode: 409, reason: 'connection_in_use' })
    const removed = await send(h.context, h.instanceAdmin, 'delete', `${PATH}/${id}`)
    expect(removed.body).toMatchObject({ statusCode: 409, reason: 'connection_in_use' })
  })

  it('supprime une connexion sans lien et le consigne', async () => {
    const created = await create()
    const removed = await send(
      h.context,
      h.instanceAdmin,
      'delete',
      `${PATH}/${created.body.id as string}`,
    )

    expect(removed.status).toBe(204)
    const actions = (
      await h.context.prisma.auditEvent.findMany({
        where: { action: { startsWith: 'integration.' } },
      })
    ).map((event) => event.action)
    expect(actions).toContain('integration.connection_deleted')
  })
})
