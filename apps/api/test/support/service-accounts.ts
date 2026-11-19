import { randomUUID } from 'node:crypto'

import type { SystemRoleSlug } from '@jalon/shared'
import request from 'supertest'

import type { AccountsContext } from './accounts.js'
import { grantRole, grantSpaceRole } from './authz.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { DelegationPolicy } from '../../src/service-accounts/delegation-policy.js'
import { ServiceAccountService } from '../../src/service-accounts/service-account.service.js'
import type { CreatedApiToken } from '../../src/service-accounts/service-account.types.js'
import { ApiTokenService } from '../../src/service-accounts/tokens/api-token.service.js'

export const SA_NAME_PREFIX = 'sa-test-'

/** Compte de service de test, créé par les services (aucun HTTP) au nom de `adminId`. */
export const seedServiceAccount = async (
  context: AccountsContext,
  adminId: string,
  name: string,
): Promise<string> => {
  const account = await context.app
    .get(ServiceAccountService)
    .create({ userId: adminId }, { name: `${SA_NAME_PREFIX}${name}` })

  return account.id
}

/** Accorde un rôle de projet ou d'espace à un compte de service. */
export const grantToServiceAccount = async (
  context: AccountsContext,
  accountId: string,
  role: SystemRoleSlug | string,
  scope: { projectId: string } | { spaceId: string },
): Promise<void> => {
  const principal = { type: 'service_account', id: accountId } as const
  if ('projectId' in scope) {
    await grantRole(context.prisma, principal, role, scope.projectId)
  } else {
    await grantSpaceRole(context.prisma, principal, role, scope.spaceId)
  }
  await context.app.get(AuthzService).bumpVersion()
}

export type TokenOptions = {
  name?: string
  /** Jours avant l'échéance (30 par défaut). */
  days?: number
  permissions?: string[]
  projects?: string[]
  spaces?: string[]
}

/**
 * Qui émet un jeton doit tenir ce que le jeton porterait : pour un compte qui a des accords, un émetteur jetable
 * reçoit les mêmes rôles sur les mêmes ressources (son adresse prolonge celle de `adminId`, donc le suffixe de
 * nettoyage de la suite). L'administrateur émet lui-même quand il tient déjà tout.
 */
const issuerFor = async (
  context: AccountsContext,
  adminId: string,
  accountId: string,
): Promise<string> => {
  const { prisma } = context
  const holds = await context.app
    .get(DelegationPolicy)
    .assertCanDelegate({ userId: adminId }, accountId)
    .then(
      () => true,
      () => false,
    )
  if (holds) {
    return adminId
  }
  const grants = await prisma.roleBinding.findMany({
    where: { principalType: 'service_account', principalId: accountId },
  })
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: adminId } })
  const issuer = await prisma.user.create({
    data: {
      email: `issuer-${randomUUID().slice(0, 8)}.${admin.email}`,
      displayName: 'Emetteur',
      status: 'active',
    },
  })
  await prisma.roleBinding.createMany({
    data: grants.map((grant) => ({
      principalType: 'user' as const,
      principalId: issuer.id,
      roleId: grant.roleId,
      scopeType: grant.scopeType,
      scopeId: grant.scopeId,
    })),
  })
  await context.app.get(AuthzService).bumpVersion()

  return issuer.id
}

/** Jeton neuf d'un compte de service ; la valeur complète est celle de la création. */
export const issueToken = async (
  context: AccountsContext,
  adminId: string,
  accountId: string,
  options: TokenOptions = {},
): Promise<CreatedApiToken> =>
  context.app
    .get(ApiTokenService)
    .create({ userId: await issuerFor(context, adminId, accountId) }, accountId, {
      name: options.name ?? 'jeton de test',
      expiresAt: new Date(Date.now() + (options.days ?? 30) * 86_400_000).toISOString(),
      ...(options.permissions === undefined ? {} : { permissions: options.permissions }),
      ...(options.projects === undefined ? {} : { projects: options.projects }),
      ...(options.spaces === undefined ? {} : { spaces: options.spaces }),
    } as never)

/** Requête de l'API publique avec le jeton en en-tête, sans en-tête CSRF ni origine : un client de serveur n'en a pas. */
export const v1 = (
  context: AccountsContext,
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  path: string,
  token?: string,
): request.Test => {
  const test = request(context.server())[method](`/api/v1${path}`)

  return token === undefined ? test : test.set('Authorization', `Bearer ${token}`)
}

/** Supprime les comptes de service de test, et avec eux leurs jetons et leurs accords. */
export const purgeServiceAccounts = async (context: AccountsContext): Promise<void> => {
  await context.prisma.user.deleteMany({
    where: { kind: 'service_account', displayName: { startsWith: SA_NAME_PREFIX } },
  })
}
