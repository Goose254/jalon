import type { AccountsContext } from './accounts.js'

/**
 * Met la base de test dans l'état d'une instance neuve : aucun accord du rôle d'administrateur et aucun réglage
 * d'installation. À appeler avant la première lecture de l'état de l'installation par l'application. Renvoie la
 * remise en état, que le fichier de test appelle à la fin.
 */
export const openSetupWorld = async (context: AccountsContext): Promise<() => Promise<void>> => {
  const { prisma } = context
  const role = await prisma.role.findUniqueOrThrow({ where: { slug: 'instance-admin' } })
  const bindings = await prisma.roleBinding.findMany({ where: { roleId: role.id } })
  const settings = await prisma.instanceSetting.findMany({
    where: { key: { startsWith: 'setup.' } },
  })
  await prisma.roleBinding.deleteMany({ where: { roleId: role.id } })
  await prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'setup.' } } })

  return async () => {
    await prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'setup.' } } })
    await prisma.roleBinding.deleteMany({ where: { roleId: role.id } })
    if (bindings.length > 0) {
      await prisma.roleBinding.createMany({ data: bindings, skipDuplicates: true })
    }
    if (settings.length > 0) {
      await prisma.instanceSetting.createMany({
        data: settings.map(({ key, value, updatedAt }) => ({
          key,
          value: value as never,
          updatedAt,
        })),
      })
    }
  }
}
