/*
 * Décor des tests de co-édition : l'application complète qui écoute sur un port éphémère, un espace autonome avec
 * des comptes de rôles différents, et de quoi obtenir un billet par la vraie route puis ouvrir un client.
 */

import type { AddressInfo } from 'node:net'

import { createAccountsApp } from './accounts.js'
import type { AccountsContext } from './accounts.js'
import { CollabClient, until } from './collab-client.js'
import type { ClientOptions } from './collab-client.js'
import { joinSpace, newPage, newSpace, purgeSpaces } from './documents.js'
import { person, purgePeople, send } from './people.js'
import type { Person } from './people.js'
import { flushTestValkey } from './valkey-test.js'
import { CollabServer } from '../../src/collab/collab.server.js'

export type CollabWorld = {
  context: AccountsContext
  port: number
  owner: Person
  editor: Person
  reader: Person
  outsider: Person
  spaceId: string
  /** Une page de l'espace. */
  pageId: string
  /** Un ticket pour la page ; `readOnly` selon les droits du compte. */
  ticketFor: (who: Person, pageId?: string) => Promise<string>
  /** Ouvre un client authentifié pour la page. */
  connect: (who: Person, options?: Partial<ClientOptions>) => Promise<CollabClient>
  /** Ouvre un client sans attendre l'authentification (pour observer un refus). */
  open: (who: Person, options?: Partial<ClientOptions>) => Promise<CollabClient>
  newPage: (title: string, parentId?: string | null) => Promise<string>
  /** Un compte neuf, avec une session neuve, qui détient ce rôle sur l'espace : pour un test qui lui retire ses droits. */
  member: (name: string, role: 'space-viewer' | 'space-member' | 'space-admin') => Promise<Person>
  /** Ferme tous les clients ouverts et attend que les pages soient enregistrées et déchargées. */
  closeClients: () => Promise<void>
  cleanup: () => Promise<void>
}

/** Démarre l'application sur un port éphémère et prépare un espace S (clé donnée) avec ses comptes. */
export const startCollabWorld = async (key: string, suffix: string): Promise<CollabWorld> => {
  const context = await createAccountsApp()
  await context.app.listen(0, '127.0.0.1')
  const port = (context.app.getHttpServer().address() as AddressInfo).port
  const owner = await person(context, `owner${suffix}`)
  const editor = await person(context, `editor${suffix}`)
  const reader = await person(context, `reader${suffix}`)
  const outsider = await person(context, `outsider${suffix}`)
  const spaceId = (await newSpace(context, key, owner)).id
  await joinSpace(context, editor, 'space-member', spaceId)
  await joinSpace(context, reader, 'space-viewer', spaceId)
  const pageId = await newPage(context, spaceId, 'Page de test', null, owner)
  const clients: CollabClient[] = []

  const ticketFor = async (who: Person, page: string = pageId): Promise<string> => {
    const response = await send(context, who, 'post', `/api/pages/${page}/collab-ticket`)
    if (response.status !== 200) {
      throw new Error(`Billet refusé (${response.status}) pour ${who.email}`)
    }

    return (response.body as { ticket: string }).ticket
  }
  const open = async (who: Person, options: Partial<ClientOptions> = {}): Promise<CollabClient> => {
    const ticket =
      'ticket' in options ? options.ticket : await ticketFor(who, options.pageId ?? pageId)
    const client = new CollabClient({ port, pageId, cookie: who.cookie, ticket, ...options })
    clients.push(client)

    return client
  }

  return {
    context,
    port,
    owner,
    editor,
    reader,
    outsider,
    spaceId,
    pageId,
    ticketFor,
    open,
    connect: async (who, options) => (await open(who, options)).ready(),
    member: async (name, role) => {
      const who = await person(context, `${name}${suffix}`)
      await joinSpace(context, who, role, spaceId)

      return who
    },
    newPage: (title, parentId = null) => newPage(context, spaceId, title, parentId, owner),
    closeClients: async () => {
      await Promise.all(clients.splice(0).map((client) => client.close()))
      // Les pages ouvertes s'enregistrent avant que les espaces soient supprimés sous elles.
      await until(() => context.app.get(CollabServer).hocuspocus.getDocumentsCount() === 0)
    },
    cleanup: async () => {
      await Promise.all(clients.splice(0).map((client) => client.close()))
      await until(() => context.app.get(CollabServer).hocuspocus.getDocumentsCount() === 0)
      await purgeSpaces(context, [key])
      await purgePeople(context, suffix)
      await flushTestValkey(context.valkey.client)
      await context.app.close()
    },
  }
}
