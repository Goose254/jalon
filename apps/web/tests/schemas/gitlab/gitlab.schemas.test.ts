import { describe, expect, it } from 'vitest'

import {
  BRANCH_PATTERN,
  REF_PATTERN,
  connectionAddressSchema,
  connectionNameSchema,
  connectionTokenSchema,
  gitlabProjectSchema,
  isBranchNameValid,
  mergeRequestTitleSchema,
  parseAutomations,
  parseConnections,
  parseCreatedBranch,
  parseCreatedMergeRequest,
  parseDeadEvents,
  parseDevelopment,
  parseHealth,
  parseLinks,
  parseReconcile,
  parseUnlink,
} from '@/schemas/gitlab/gitlab.schemas'
import { AUTOMATION, CONNECTION, DEVELOPMENT, LINK } from '@tests/utils/gitlabFixtures'

describe('lecture des réponses GitLab', () => {
  it('lit les connexions sans jeton', () => {
    const [connection] = parseConnections({ connections: [CONNECTION] })

    expect(connection?.tokenHint).toBe('x4Kq')
    expect(connection).not.toHaveProperty('token')
  })

  it('refuse une connexion mal formée', () => {
    expect(() => parseConnections({ connections: [{ id: 'k1' }] })).toThrow()
  })

  it('lit les liens, leur santé et leur retrait', () => {
    expect(parseLinks({ links: [LINK] })[0]?.gitlabProject.path).toBe('equipe/portail')
    expect(parseHealth({ state: 'hook_missing' })).toBe('hook_missing')
    expect(parseHealth({ state: 'no_webhook' })).toBe('no_webhook')
    expect(() => parseHealth({ state: 'inconnu' })).toThrow()
    expect(parseUnlink({ hookRemoved: false })).toEqual({ hookRemoved: false })
  })

  it('lit la réconciliation, avec ou sans date de départ', () => {
    expect(
      parseReconcile({ mergeRequests: 3, tags: 1, since: '2026-11-10T00:00:00.000Z' }),
    ).toEqual({
      mergeRequests: 3,
      tags: 1,
      branches: 0,
      commits: 0,
      since: '2026-11-10T00:00:00.000Z',
    })
    expect(parseReconcile({ mergeRequests: 0, tags: 0 }).since).toBeNull()
    expect(parseReconcile({ mergeRequests: 0, tags: 0, branches: 2, commits: 5 })).toMatchObject({
      branches: 2,
      commits: 5,
    })
  })

  it('lit les événements abandonnés', () => {
    const [event] = parseDeadEvents({
      events: [
        {
          id: 'e1',
          linkId: 'l1',
          repository: 'equipe/portail',
          kind: 'push',
          receivedAt: '2026-11-15T08:30:00.000Z',
          attempts: 6,
          error: null,
        },
      ],
    })

    expect(event?.attempts).toBe(6)
  })

  it('lit les règles avec leurs dépôts, et refuse un déclencheur inconnu', () => {
    const list = parseAutomations({
      automations: [AUTOMATION],
      links: [{ id: 'l1', repository: 'equipe/portail', enabled: true, webhook: true }],
    })

    expect(list.automations[0]?.targetStatus.category).toBe('done')
    expect(() =>
      parseAutomations({ automations: [{ ...AUTOMATION, trigger: 'push' }], links: [] }),
    ).toThrow()
  })

  it('lit le panneau de développement et les créations', () => {
    expect(parseDevelopment(DEVELOPMENT).branches[0]?.name).toBe('alp-2-page')
    expect(
      parseCreatedBranch({
        branch: { linkId: 'l1', repository: 'equipe/portail', name: 'b', webUrl: null },
      }).webUrl,
    ).toBeNull()
    expect(
      parseCreatedMergeRequest({
        mergeRequest: {
          linkId: 'l1',
          repository: 'equipe/portail',
          iid: 4,
          title: 'T',
          state: 'opened',
          sourceBranch: 'b',
          targetBranch: 'main',
          webUrl: 'https://gitlab.example.com/m/4',
        },
      }).iid,
    ).toBe(4)
  })
})

describe('saisies', () => {
  it('rogne le nom et refuse un nom vide ou trop long', () => {
    expect(connectionNameSchema.parse('  GitLab  ')).toBe('GitLab')
    expect(connectionNameSchema.safeParse('   ').success).toBe(false)
    expect(connectionNameSchema.safeParse('x'.repeat(101)).success).toBe(false)
  })

  it("exige une adresse, et un jeton d'au moins huit caractères", () => {
    expect(connectionAddressSchema.safeParse('').success).toBe(false)
    expect(connectionAddressSchema.safeParse('https://gitlab.example.com').success).toBe(true)
    expect(connectionTokenSchema.safeParse('court').success).toBe(false)
    expect(connectionTokenSchema.safeParse('glpat-assez-long').success).toBe(true)
  })

  it('accepte un projet GitLab par chemin ou par identifiant', () => {
    expect(gitlabProjectSchema.safeParse('groupe/projet').success).toBe(true)
    expect(gitlabProjectSchema.safeParse('42').success).toBe(true)
    expect(gitlabProjectSchema.safeParse('  ').success).toBe(false)
  })

  it('juge un nom de branche comme le serveur', () => {
    expect(isBranchNameValid('alp-2-page')).toBe(true)
    expect(isBranchNameValid('feature/alp-2')).toBe(true)
    expect(
      ['', 'mauvais nom', 'a..b', 'fin/', '-debut', 'x.lock', 'a//b'].map(isBranchNameValid),
    ).toEqual(Array(7).fill(false))
  })

  it('accepte les jokers dans un motif de branche, pas ailleurs', () => {
    expect(BRANCH_PATTERN.test('release/*')).toBe(true)
    expect(BRANCH_PATTERN.test('v?.0')).toBe(true)
    expect(BRANCH_PATTERN.test('release 1')).toBe(false)
    expect(REF_PATTERN.test('v1.0.0')).toBe(true)
    expect(REF_PATTERN.test('a b')).toBe(false)
  })

  it('exige un titre de merge request de 1 à 255 caractères', () => {
    expect(mergeRequestTitleSchema.safeParse(' ').success).toBe(false)
    expect(mergeRequestTitleSchema.safeParse('x'.repeat(256)).success).toBe(false)
    expect(mergeRequestTitleSchema.safeParse('ALP-2 Titre').success).toBe(true)
  })
})
