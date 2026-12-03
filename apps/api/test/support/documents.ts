import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { grantSpaceRole } from './authz.js'
import { testOutbox } from './outbox.js'
import { send } from './people.js'
import type { Person } from './people.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { PageWriteRepo } from '../../src/pages/page-write.repo.js'
import { SpaceRepo } from '../../src/spaces/space.repo.js'

export const NOT_FOUND = { statusCode: 404, message: 'Introuvable.' }
export const FORBIDDEN = { statusCode: 403, message: 'Accès refusé.' }
export const UNKNOWN = '00000000-0000-7000-8000-000000000009'

/** Crée un espace autonome dont `owner` est l'administrateur. */
export const newSpace = async (
  context: AccountsContext,
  key: string,
  owner: Person,
): Promise<{ id: string; key: string }> => {
  const space = await new SpaceRepo(context.prisma).createWithAdmin(
    { key, name: `Espace ${key}` },
    owner.id,
  )
  if (space === null) {
    throw new Error(`La clé ${key} est déjà prise.`)
  }

  await context.app.get(AuthzService).bumpVersion()

  return { id: space.id, key: space.key }
}

/** Crée une page (en dernier parmi ses sœurs) et renvoie son identifiant. */
export const newPage = async (
  context: AccountsContext,
  spaceId: string,
  title: string,
  parentId: string | null,
  author: Person,
): Promise<string> => {
  const result = await new PageWriteRepo(context.prisma, testOutbox(context.prisma)).create(
    spaceId,
    { title, parentId, authorId: author.id },
    { at: 'bottom' },
  )
  if (result.kind !== 'created') {
    throw new Error(`La page ${title} n'a pas pu être créée.`)
  }

  return result.id
}

/** Donne un rôle d'espace à un compte (accord direct, sans passer par l'API). */
export const joinSpace = (
  context: AccountsContext,
  who: Person,
  slug: 'space-viewer' | 'space-member' | 'space-admin',
  spaceId: string,
): Promise<void> => grantAndBump(context, who, slug, spaceId)

const grantAndBump = async (
  context: AccountsContext,
  who: Person,
  slug: string,
  spaceId: string,
): Promise<void> => {
  await grantSpaceRole(context.prisma, { type: 'user', id: who.id }, slug, spaceId)
  await context.app.get(AuthzService).bumpVersion()
}

type Principal = { type: 'user' | 'group'; id: string }

/** Remplace la liste de restriction d'un genre sur une page. */
export const restrict = (
  context: AccountsContext,
  who: Person,
  pageId: string,
  kind: 'view' | 'edit',
  principals: readonly Principal[],
): Promise<Response> =>
  send(context, who, 'put', `/api/pages/${pageId}/restrictions/${kind}`, {
    principals: [...principals],
  })

export const user = (who: Person): Principal => ({ type: 'user', id: who.id })

/** Identifiants des pages d'une réponse d'arbre ou de liste. */
export const idsOf = (response: Response): string[] =>
  (response.body.pages as { id: string }[]).map((page) => page.id)

/** Supprime les espaces de test par clé : leurs pages, accords et restrictions partent avec eux. */
export const purgeSpaces = async (
  context: AccountsContext,
  keys: readonly string[],
): Promise<void> => {
  await context.prisma.space.deleteMany({ where: { key: { in: [...keys] } } })
}
