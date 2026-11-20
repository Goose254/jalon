/*
 * Client de co-édition pour les tests : un document Yjs et sa présence reliés à une vraie WebSocket sur `/collab`,
 * avec le protocole de Hocuspocus écrit à la main. Il envoie le cookie et l'origine que choisit le test, présente le
 * billet donné et permet d'envoyer des messages qu'un client honnête n'enverrait pas.
 */

import { pageSchema } from '@jalon/editor/extensions'
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from '@tiptap/y-tiptap'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import WebSocket from 'ws'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

import { TEST_APP_ORIGIN } from './test-env.js'

export const FIELD = 'default'

const MESSAGE = {
  sync: 0,
  awareness: 1,
  auth: 2,
  queryAwareness: 3,
  syncReply: 4,
  stateless: 5,
  close: 7,
  syncStatus: 8,
}

export type ClientOptions = {
  port: number
  pageId: string
  /** `nom=valeur` du cookie de session ; absent : aucun cookie n'est envoyé. */
  cookie?: string | undefined
  /** Origine envoyée ; `null` : aucune. Par défaut, celle du site. */
  origin?: string | null
  /** Billet présenté comme jeton ; absent : aucun message d'authentification n'est envoyé. */
  ticket?: string | undefined
}

export type Closed = { code: number; reason: string }

/** Tente seulement l'ouverture : le statut HTTP du refus, ou `opened` quand la WebSocket s'est ouverte. */
export const attemptUpgrade = (
  options: Omit<ClientOptions, 'pageId' | 'ticket'>,
): Promise<number | 'opened'> =>
  new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${options.port}/collab`, {
      headers: headersOf(options),
    })
    ws.on('unexpected-response', (_request, response) => {
      response.resume()
      resolve(response.statusCode ?? 0)
    })
    ws.on('open', () => {
      resolve('opened')
      ws.close()
    })
    ws.on('error', () => undefined)
  })

const headersOf = (options: {
  cookie?: string | undefined
  origin?: string | null
}): Record<string, string> => ({
  ...(options.cookie === undefined ? {} : { Cookie: options.cookie }),
  ...(options.origin === null ? {} : { Origin: options.origin ?? TEST_APP_ORIGIN }),
})

const frame = (
  pageId: string,
  type: number,
  write: (encoder: encoding.Encoder) => void,
): Uint8Array => {
  const encoder = encoding.createEncoder()
  encoding.writeVarString(encoder, pageId)
  encoding.writeVarUint(encoder, type)
  write(encoder)

  return encoding.toUint8Array(encoder)
}

export class CollabClient {
  readonly doc = new Y.Doc()
  readonly awareness = new awarenessProtocol.Awareness(this.doc)
  readonly ws: WebSocket
  /** Statut HTTP d'un refus d'ouverture. */
  refusedWith: number | null = null
  /** `readonly` ou `read-write`, une fois authentifié ; `null` avant. */
  scope: 'readonly' | 'read-write' | null = null
  /** Motif d'un refus d'authentification envoyé par le serveur. */
  denied: string | null = null
  closed: Closed | null = null
  /** Acquittements de mises à jour : vrai quand le serveur a appliqué, faux quand il a refusé. */
  readonly statuses: boolean[] = []
  /** Messages sans état reçus du serveur, dans l'ordre. */
  readonly stateless: string[] = []
  private synced = false
  readonly closedPromise: Promise<Closed>
  private resolveClosed: (value: Closed) => void = () => undefined

  constructor(private readonly options: ClientOptions) {
    this.closedPromise = new Promise((resolve) => {
      this.resolveClosed = resolve
    })
    this.ws = new WebSocket(`ws://127.0.0.1:${options.port}/collab`, {
      headers: headersOf(options),
    })
    this.ws.binaryType = 'nodebuffer'
    this.ws.on('unexpected-response', (_request, response) => {
      response.resume()
      this.refusedWith = response.statusCode ?? 0
      this.finish({ code: 1006, reason: `http ${this.refusedWith}` })
    })
    this.ws.on('open', () => this.start())
    this.ws.on('message', (data: Buffer) => this.receive(new Uint8Array(data)))
    this.ws.on('close', (code, reason) => this.finish({ code, reason: reason.toString() }))
    this.ws.on('error', () => undefined)
    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== 'server' && this.scope !== null) {
        this.send(frame(options.pageId, MESSAGE.sync, (e) => syncProtocol.writeUpdate(e, update)))
      }
    })
    this.awareness.on(
      'update',
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        if (origin === 'local' && this.scope !== null) {
          const ids = [...added, ...updated, ...removed]
          this.send(
            frame(options.pageId, MESSAGE.awareness, (e) =>
              encoding.writeVarUint8Array(
                e,
                awarenessProtocol.encodeAwarenessUpdate(this.awareness, ids),
              ),
            ),
          )
        }
      },
    )
  }

  get pageId(): string {
    return this.options.pageId
  }

  private finish(info: Closed): void {
    if (this.closed === null) {
      this.closed = info
      this.resolveClosed(info)
    }
  }

  private start(): void {
    if (this.options.ticket !== undefined) {
      this.send(
        frame(this.options.pageId, MESSAGE.auth, (e) => {
          encoding.writeVarUint(e, 0)
          encoding.writeVarString(e, this.options.ticket ?? '')
        }),
      )
      this.send(
        frame(this.options.pageId, MESSAGE.sync, (e) => syncProtocol.writeSyncStep1(e, this.doc)),
      )
    }
  }

  send(bytes: Uint8Array): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes)
    }
  }

  private receive(message: Uint8Array): void {
    const decoder = decoding.createDecoder(message)
    decoding.readVarString(decoder)
    const type = decoding.readVarUint(decoder)
    if (type === MESSAGE.auth) {
      const sub = decoding.readVarUint(decoder)
      const text = decoding.readVarString(decoder)
      if (sub === 2) {
        this.scope = text === 'readonly' ? 'readonly' : 'read-write'
      } else if (sub === 1) {
        this.denied = text
      }
    } else if (type === MESSAGE.sync || type === MESSAGE.syncReply) {
      const reply = encoding.createEncoder()
      encoding.writeVarString(reply, this.options.pageId)
      encoding.writeVarUint(reply, MESSAGE.sync)
      const header = encoding.length(reply)
      const kind = syncProtocol.readSyncMessage(decoder, reply, this.doc, 'server')
      if (encoding.length(reply) > header) {
        this.send(encoding.toUint8Array(reply))
      }
      if (kind === syncProtocol.messageYjsSyncStep2) {
        this.synced = true
      }
    } else if (type === MESSAGE.awareness) {
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        decoding.readVarUint8Array(decoder),
        'server',
      )
    } else if (type === MESSAGE.stateless) {
      this.stateless.push(decoding.readVarString(decoder))
    } else if (type === MESSAGE.syncStatus) {
      this.statuses.push(decoding.readVarInt(decoder) === 1)
    }
  }

  /** Attend l'authentification et la synchronisation initiale. */
  async ready(timeoutMs = 5000): Promise<this> {
    await until(() => this.synced || this.closed !== null, timeoutMs)
    if (!this.synced) {
      throw new Error(`Connexion non établie : ${JSON.stringify(this.closed ?? this.denied)}`)
    }

    return this
  }

  /** Remplace le contenu du document local par ces paragraphes (par différence, comme l'éditeur). */
  setParagraphs(...texts: string[]): void {
    const json = {
      type: 'doc',
      content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
    }
    prosemirrorJSONToYXmlFragment(pageSchema(), json, this.doc.getXmlFragment(FIELD))
  }

  /** Le document local, tel que l'éditeur l'aurait. */
  json(): unknown {
    return yXmlFragmentToProseMirrorRootNode(this.doc.getXmlFragment(FIELD), pageSchema()).toJSON()
  }

  /** Les textes des paragraphes du document local. */
  paragraphs(): string[] {
    const json = this.json() as { content?: { content?: { text?: string }[] }[] }

    return (json.content ?? []).map((block) =>
      (block.content ?? []).map((node) => node.text ?? '').join(''),
    )
  }

  /** Les identités que le serveur relaie, par identifiant de présence. */
  presence(): Map<number, { user?: { userId: string; name: string; color: string } }> {
    return this.awareness.getStates() as Map<
      number,
      { user?: { userId: string; name: string; color: string } }
    >
  }

  /** Ferme la socket proprement et attend la fin. */
  async close(): Promise<void> {
    if (this.closed === null) {
      this.ws.close()
      await this.closedPromise
    }
    this.awareness.destroy()
    this.doc.destroy()
  }
}

/** Message de présence écrit à la main : états arbitraires pour des identifiants de client arbitraires. */
export const forgedAwareness = (pageId: string, states: Record<number, unknown>): Uint8Array => {
  const encoder = encoding.createEncoder()
  encoding.writeVarString(encoder, pageId)
  encoding.writeVarUint(encoder, MESSAGE.awareness)
  const body = encoding.createEncoder()
  encoding.writeVarUint(body, Object.keys(states).length)
  for (const [id, state] of Object.entries(states)) {
    encoding.writeVarUint(body, Number(id))
    encoding.writeVarUint(body, 1000)
    encoding.writeVarString(body, JSON.stringify(state))
  }
  encoding.writeVarUint8Array(encoder, encoding.toUint8Array(body))

  return encoding.toUint8Array(encoder)
}

/** Message de mise à jour écrit à la main, pour un document donné. */
export const forgedUpdate = (pageId: string, update: Uint8Array): Uint8Array =>
  frame(pageId, MESSAGE.sync, (e) => syncProtocol.writeUpdate(e, update))

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

/** Attend que la condition devienne vraie ; renvoie `false` au délai. */
export const until = async (
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 5000,
): Promise<boolean> => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await condition()) {
      return true
    }
    await sleep(15)
  }

  return false
}
