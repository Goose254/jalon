import { describe, expect, it } from 'vitest'

import {
  accountNameSchema,
  parseCreatedToken,
  parseDeliveries,
  parseDestinations,
  parseGrantableRoles,
  parseServiceAccountDetail,
  parseServiceAccounts,
  parseTokens,
  parseWebhooks,
  parseWebhookWithSecret,
  webhookUrlSchema,
} from '@/schemas/integrations/integrations.schemas'

const TOKEN = {
  id: 't1',
  name: 'ci',
  prefix: 'jln_',
  lastFour: '9fKq',
  expiresAt: '2027-01-01T00:00:00.000Z',
  narrowing: { permissions: ['project.read'], projects: ['p1'] },
  state: 'active',
  createdAt: '2026-11-01T00:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  lastUsedIp: null,
}

const WEBHOOK = {
  id: 'w1',
  name: 'Pont',
  url: 'https://hooks.example.com/x',
  events: ['issue.created'],
  enabled: false,
  disabledReason: 'consecutive_failures',
  disabledAt: '2026-11-10T00:00:00.000Z',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

describe('schémas des intégrations', () => {
  it('lit la liste des comptes de service', () => {
    const accounts = parseServiceAccounts({
      serviceAccounts: [
        {
          id: 'a1',
          name: 'Robot',
          description: '',
          active: true,
          createdAt: '2026-11-01T00:00:00.000Z',
          createdBy: null,
          activeTokenCount: 2,
          grantCount: 3,
          nextTokenExpiry: '2026-12-01T00:00:00.000Z',
          lastUsedAt: null,
        },
      ],
    })

    expect(accounts[0]).toMatchObject({
      activeTokenCount: 2,
      grantCount: 3,
      nextTokenExpiry: '2026-12-01T00:00:00.000Z',
      lastUsedAt: null,
    })
  })

  it('lit le détail avec les clés effectives et les rôles accordables', () => {
    const detail = parseServiceAccountDetail({
      id: 'a1',
      name: 'Robot',
      description: '',
      active: true,
      createdAt: '2026-11-01T00:00:00.000Z',
      createdBy: null,
      activeTokenCount: 0,
      grantCount: 1,
      nextTokenExpiry: null,
      lastUsedAt: null,
      effectiveKeys: ['project.read'],
    })
    const roles = parseGrantableRoles({
      roles: [
        { id: 'r1', slug: 'project-viewer', name: 'Lecteur', scope: 'project', isSystem: true },
      ],
    })

    expect(detail.effectiveKeys).toEqual(['project.read'])
    expect(roles[0]?.scope).toBe('project')
    expect(() =>
      parseGrantableRoles({
        roles: [{ id: 'r1', slug: 'x', name: 'X', scope: 'instance', isSystem: false }],
      }),
    ).toThrow()
  })

  it('lit les jetons sans valeur, et la valeur seulement dans la réponse de création', () => {
    expect(parseTokens({ tokens: [TOKEN] })[0]).not.toHaveProperty('token')
    expect(parseCreatedToken({ ...TOKEN, token: 'jln_valeur' }).token).toBe('jln_valeur')
  })

  it('refuse un état de jeton inconnu', () => {
    expect(() => parseTokens({ tokens: [{ ...TOKEN, state: 'autre' }] })).toThrow()
  })

  it('lit les destinations, les webhooks, le secret de création et les livraisons', () => {
    expect(
      parseDestinations({ destinations: [{ id: 'd', host: 'a.example.com', createdAt: 'x' }] }),
    ).toHaveLength(1)
    expect(parseWebhooks({ webhooks: [WEBHOOK] })[0]?.disabledReason).toBe('consecutive_failures')
    expect(parseWebhookWithSecret({ ...WEBHOOK, secret: 'whsec_x' }).secret).toBe('whsec_x')
    expect(
      parseDeliveries({
        deliveries: [
          {
            id: 'd1',
            webhookId: 'w1',
            event: 'webhook.test',
            state: 'dead',
            attempts: 8,
            responseStatus: 503,
            durationMs: 100,
            error: 'http_503',
            createdAt: 'x',
            nextAttemptAt: null,
            finishedAt: null,
          },
        ],
      })[0]?.state,
    ).toBe('dead')
  })

  it('refuse un événement de webhook hors du catalogue partagé', () => {
    expect(() =>
      parseWebhooks({ webhooks: [{ ...WEBHOOK, events: ['issue.exploded'] }] }),
    ).toThrow()
  })

  it("valide le nom d'un compte et l'adresse d'un webhook", () => {
    expect(accountNameSchema.safeParse('   ').success).toBe(false)
    expect(webhookUrlSchema.safeParse('https://hooks.example.com/x').success).toBe(true)
    expect(webhookUrlSchema.safeParse('http://hooks.example.com/x').success).toBe(true)
    expect(webhookUrlSchema.safeParse('ftp://hooks.example.com').success).toBe(false)
    expect(webhookUrlSchema.safeParse('pas une adresse').success).toBe(false)
  })
})
