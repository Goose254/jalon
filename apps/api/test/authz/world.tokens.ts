import type { World } from './world.js'
import { ServiceAccountService } from '../../src/service-accounts/service-account.service.js'
import { ApiTokenService } from '../../src/service-accounts/tokens/api-token.service.js'
import type { AccountsContext } from '../support/accounts.js'
import { seedConnection } from '../support/oauth.js'
import {
  grantToServiceAccount,
  issueToken,
  seedServiceAccount,
} from '../support/service-accounts.js'

/** Les profils de l'API publique : ce que le jeton présenté (ou son absence) est. */
export const TOKEN_PERSONAS = [
  'anonymous',
  'sessionCookie',
  'malformed',
  'expired',
  'revoked',
  'deactivated',
  'full',
  'narrowed',
  'onlyB',
  'otherAccount',
  'personalWrite',
  'personalRead',
  'personalOtherPerson',
  'personalExpired',
  'personalRevoked',
  'personalOtherResource',
] as const

export type TokenPersona = (typeof TOKEN_PERSONAS)[number]

export type TokenWorld = {
  /** En-têtes d'un profil : le jeton en `Authorization`, ou le cookie d'une session. */
  headersOf: (persona: TokenPersona) => Promise<Record<string, string>>
}

/**
 * Les comptes de service de la matrice de l'API publique, tous créés par l'administrateur de l'instance du monde.
 * `full` : administrateur du projet A et de l'espace S. `narrowed` : le même compte, jeton limité à la lecture.
 * `onlyB` : un compte administrateur de A et B et membre de S, jeton limité au projet B et à l'espace S. `otherAccount` :
 * administrateur du seul projet B. `expired`, `revoked` et `deactivated` : jeton de `full` perdu de trois façons.
 * `personal*` : jetons de connexions d'assistants. `personalWrite` : l'administrateur du projet A, en lecture et écriture ;
 * `personalRead` : la même personne, en lecture seule ; `personalOtherPerson` : l'administrateur du seul projet B ;
 * `personalExpired`, `personalRevoked` et `personalOtherResource` : une connexion perdue, ou délivrée pour un autre serveur.
 */
export const seedTokenWorld = async (
  context: AccountsContext,
  world: World,
): Promise<TokenWorld> => {
  const admin = world.userIds.instanceAdmin
  const full = await seedServiceAccount(context, admin, 'full')
  await grantToServiceAccount(context, full, 'project-admin', { projectId: world.projectA.id })
  await grantToServiceAccount(context, full, 'space-admin', { spaceId: world.spaceS.id })
  const wide = await seedServiceAccount(context, admin, 'wide')
  await grantToServiceAccount(context, wide, 'project-admin', { projectId: world.projectA.id })
  await grantToServiceAccount(context, wide, 'project-admin', { projectId: world.projectB.id })
  await grantToServiceAccount(context, wide, 'space-member', { spaceId: world.spaceS.id })
  const other = await seedServiceAccount(context, admin, 'other')
  await grantToServiceAccount(context, other, 'project-admin', { projectId: world.projectB.id })
  const lost = await seedServiceAccount(context, admin, 'lost')
  await grantToServiceAccount(context, lost, 'project-admin', { projectId: world.projectA.id })

  const tokens = {
    full: (await issueToken(context, admin, full)).token,
    narrowed: (
      await issueToken(context, admin, full, { permissions: ['project.read', 'page.read'] })
    ).token,
    onlyB: (
      await issueToken(context, admin, wide, {
        projects: [world.projectB.id],
        spaces: [world.spaceS.id],
      })
    ).token,
    otherAccount: (await issueToken(context, admin, other)).token,
  }
  const expired = await issueToken(context, admin, full)
  await context.prisma.apiToken.update({
    where: { id: expired.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  })
  const revoked = await issueToken(context, admin, full)
  await context.app.get(ApiTokenService).revoke({ userId: admin }, full, revoked.id)
  const deactivated = (await issueToken(context, admin, lost)).token
  await context.app.get(ServiceAccountService).deactivate({ userId: admin }, lost)

  const personal = {
    personalWrite: (await seedConnection(context, world.userIds.adminA)).access,
    personalRead: (await seedConnection(context, world.userIds.adminA, { access: 'read' })).access,
    personalOtherPerson: (await seedConnection(context, world.userIds.adminB)).access,
    personalExpired: (
      await seedConnection(context, world.userIds.adminA, {
        accessExpiresAt: new Date(Date.now() - 1000),
      })
    ).access,
    personalOtherResource: (
      await seedConnection(context, world.userIds.adminA, {
        resource: 'https://autre.example.com/api/mcp',
      })
    ).access,
  }
  const revokedConnection = await seedConnection(context, world.userIds.adminA)
  await context.prisma.oAuthConnection.update({
    where: { id: revokedConnection.id },
    data: { revokedAt: new Date() },
  })

  const bearer = (token: string): Record<string, string> => ({ Authorization: `Bearer ${token}` })

  return {
    headersOf: async (persona) => {
      switch (persona) {
        case 'anonymous':
          return {}
        case 'sessionCookie':
          return { Cookie: (await world.cookieOf('instanceAdmin')) as string }
        case 'malformed':
          return bearer(`jln_${'a'.repeat(49)}`)
        case 'expired':
          return bearer(expired.token)
        case 'revoked':
          return bearer(revoked.token)
        case 'deactivated':
          return bearer(deactivated)
        case 'personalRevoked':
          return bearer(revokedConnection.access)
        case 'personalWrite':
        case 'personalRead':
        case 'personalOtherPerson':
        case 'personalExpired':
        case 'personalOtherResource':
          return bearer(personal[persona])
        default:
          return bearer(tokens[persona])
      }
    },
  }
}
