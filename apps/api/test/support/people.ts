import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { call } from './admin.js'
import type { Method } from './admin.js'
import { grantRole } from './authz.js'
import { SessionService } from '../../src/session/session.service.js'

/** Un compte de test avec une session ouverte (cookie) : sans mot de passe ni second facteur. */
export type Person = { id: string; email: string; cookie: string }

export const person = async (
  context: AccountsContext,
  email: string,
  status: 'active' | 'invited' | 'deactivated' = 'active',
): Promise<Person> => {
  const user = await context.prisma.user.create({
    data: { email, displayName: email.split('@')[0] ?? email, status },
  })
  const id = await context.app
    .get(SessionService)
    .create({ userId: user.id, ip: null, userAgent: null, method: 'local' })

  return { id: user.id, email, cookie: `jalon_sid=${id}` }
}

/** Compte actif qui détient `slug` à l'instance. */
export const withInstanceRole = async (
  context: AccountsContext,
  email: string,
  slug: string,
): Promise<Person> => {
  const who = await person(context, email)
  await grantRole(context.prisma, { type: 'user', id: who.id }, slug)

  return who
}

/** Requête avec un corps JSON optionnel. */
export const send = async (
  context: AccountsContext,
  who: Person,
  method: Method,
  path: string,
  body?: object,
): Promise<Response> => {
  const test = call(context, method, path, who.cookie)

  return body === undefined ? test : test.send(body)
}

/** Supprime les comptes, groupes, projets et rôles de test créés sous ce suffixe d'adresse. */
export const purgePeople = async (
  context: AccountsContext,
  suffix: string,
  projectKeys: readonly string[] = [],
): Promise<void> => {
  const { prisma } = context
  await prisma.user.deleteMany({ where: { email: { endsWith: suffix } } })
  await prisma.group.deleteMany({ where: { name: { startsWith: 'suite-' } } })
  await prisma.project.deleteMany({ where: { key: { in: [...projectKeys] } } })
  await prisma.role.deleteMany({ where: { isSystem: false, name: { startsWith: 'Suite ' } } })
}

export const roleIdOf = async (context: AccountsContext, slug: string): Promise<string> =>
  (await context.prisma.role.findUniqueOrThrow({ where: { slug } })).id
