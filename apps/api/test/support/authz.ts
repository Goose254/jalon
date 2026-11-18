import type { SystemRoleSlug } from '@jalon/shared'

import type { PrismaService } from '../../src/database/prisma.service.js'

/** Accorde un rôle système (d'instance, ou de projet quand `projectId` est donné) à un compte ou à un groupe. */
export const grantRole = async (
  prisma: PrismaService,
  principal: { type: 'user' | 'group' | 'service_account'; id: string },
  slug: SystemRoleSlug | string,
  projectId: string | null = null,
): Promise<void> => {
  const role = await prisma.role.findUniqueOrThrow({ where: { slug } })
  await prisma.roleBinding.create({
    data: {
      principalType: principal.type,
      principalId: principal.id,
      roleId: role.id,
      scopeType: projectId === null ? 'instance' : 'project',
      scopeId: projectId,
    },
  })
}

/** Accorde un rôle d'espace à un compte ou à un groupe sur un espace autonome. */
export const grantSpaceRole = async (
  prisma: PrismaService,
  principal: { type: 'user' | 'group' | 'service_account'; id: string },
  slug: SystemRoleSlug | string,
  spaceId: string,
): Promise<void> => {
  const role = await prisma.role.findUniqueOrThrow({ where: { slug } })
  await prisma.roleBinding.create({
    data: {
      principalType: principal.type,
      principalId: principal.id,
      roleId: role.id,
      scopeType: 'space',
      scopeId: spaceId,
    },
  })
}

/** Fait du compte un administrateur de l'instance par un accord direct. */
export const grantInstanceAdmin = (prisma: PrismaService, userId: string): Promise<void> =>
  grantRole(prisma, { type: 'user', id: userId }, 'instance-admin')

/** Retire tous les accords du rôle d'administrateur de l'instance, quel que soit leur principal. */
export const clearInstanceAdmins = async (prisma: PrismaService): Promise<void> => {
  await prisma.roleBinding.deleteMany({ where: { role: { slug: 'instance-admin' } } })
}

/** Nombre d'accords directs du rôle d'administrateur de l'instance pour ce compte. */
export const directAdminGrants = (prisma: PrismaService, userId: string): Promise<number> =>
  prisma.roleBinding.count({
    where: {
      principalType: 'user',
      principalId: userId,
      scopeType: 'instance',
      role: { slug: 'instance-admin' },
    },
  })

/** Comptes de test (`@example.test`) actifs qui portent un accord direct du rôle d'administrateur. */
export const countActiveDirectAdmins = async (prisma: PrismaService): Promise<number> => {
  const bindings = await prisma.roleBinding.findMany({
    where: { principalType: 'user', role: { slug: 'instance-admin' } },
    select: { principalId: true },
  })

  return prisma.user.count({
    where: {
      id: { in: bindings.map((binding) => binding.principalId) },
      status: 'active',
      email: { endsWith: '@example.test' },
    },
  })
}
