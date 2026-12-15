/*
 * Session IMAP portée par imapflow. La connexion est toujours chiffrée (TLS d'emblée, ou STARTTLS exigé) et le
 * certificat toujours vérifié, sans réglage pour s'en passer. L'hôte passe par la politique d'adresse des appels
 * sortants : il est résolu et jugé, puis la connexion se fait à l'adresse jugée, le nom ne servant plus qu'à vérifier
 * le certificat. Les messages se lisent sans être marqués lus (`BODY.PEEK`).
 */

// -- Imports bibliothèques --
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

import { ImapFlow } from 'imapflow'

// -- Imports internes --
import { MESSAGE_MAX_BYTES, MailboxFolderMissing } from './mailbox.js'
import type { InboundMailConfig, MailboxEntry, MailboxOpener, MailboxSession } from './mailbox.js'
import { AddressRefusal, checkResolvedHost, isInternalAddress } from '../outbound/address-policy.js'
import type { AddressPolicy } from '../outbound/address-policy.js'

const TIMEOUT_MS = 20_000

/** Adresse à joindre : l'hôte jugé par la politique, résolu une fois quand les réseaux internes sont refusés. */
const resolvedHost = async (host: string, policy: AddressPolicy): Promise<string> => {
  await checkResolvedHost(host, policy)
  const bare = host.replace(/^\[|\]$/g, '')
  if (policy.allowPrivateNetworks || isIP(bare) !== 0) {
    return bare
  }
  const [first] = await lookup(bare, { all: true })
  if (first === undefined || isInternalAddress(first.address)) {
    throw new AddressRefusal('private_network')
  }

  return first.address
}

class ImapSession implements MailboxSession {
  constructor(
    private readonly client: ImapFlow,
    private readonly config: InboundMailConfig,
    private readonly release: () => void,
    readonly uidValidity: string,
  ) {}

  async status(): Promise<{ messages: number; unseen: number }> {
    const status = await this.client.status(this.config.folder, { messages: true, unseen: true })
    if (status === false) {
      throw new MailboxFolderMissing()
    }

    return { messages: status.messages ?? 0, unseen: status.unseen ?? 0 }
  }

  async unseen(limit: number): Promise<MailboxEntry[]> {
    const found = await this.client.search({ seen: false }, { uid: true })
    const uids = (Array.isArray(found) ? found : []).sort((a, b) => a - b).slice(0, limit)
    if (uids.length === 0) {
      return []
    }
    const entries: MailboxEntry[] = []
    for await (const message of this.client.fetch(uids, { uid: true, size: true }, { uid: true })) {
      entries.push({ uid: message.uid, size: message.size ?? Number.MAX_SAFE_INTEGER })
    }

    return entries.sort((a, b) => a.uid - b.uid)
  }

  async headers(uid: number): Promise<Buffer> {
    const message = await this.client.fetchOne(String(uid), { headers: true }, { uid: true })

    return message === false ? Buffer.alloc(0) : (message.headers ?? Buffer.alloc(0))
  }

  async source(uid: number): Promise<Buffer> {
    const message = await this.client.fetchOne(String(uid), { source: true }, { uid: true })

    return message === false ? Buffer.alloc(0) : (message.source ?? Buffer.alloc(0))
  }

  async finish(uid: number): Promise<void> {
    if (this.config.afterProcessing === 'delete') {
      await this.client.messageDelete(String(uid), { uid: true })

      return
    }
    await this.client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true })
    await this.client.messageMove(String(uid), this.config.processedFolder, { uid: true })
  }

  async setAside(uid: number): Promise<void> {
    await this.client.messageFlagsAdd(String(uid), ['\\Seen', '\\Flagged'], { uid: true })
  }

  async close(): Promise<void> {
    this.release()
    try {
      await this.client.logout()
    } catch {
      this.client.close()
    }
  }
}

/**
 * Autorités supplémentaires dont un certificat de serveur peut dépendre. Aucun réglage ne les fournit : seuls les tests
 * en passent une, pour joindre un serveur IMAP de test sur la boucle locale.
 */
export type ImapTrust = { ca: string }

/**
 * Ouvre une session sur le dossier réglé ; le dossier de destination est créé au besoin. Le mode `tls` chiffre dès la
 * connexion ; le mode `starttls` exige la montée en TLS et échoue quand le serveur ne la propose pas.
 */
export const imapOpener =
  (policy: AddressPolicy, trust?: ImapTrust): MailboxOpener =>
  async (config: InboundMailConfig): Promise<MailboxSession> => {
    const name = config.host.replace(/^\[|\]$/g, '')
    const named = isIP(name) === 0
    const client = new ImapFlow({
      host: await resolvedHost(config.host, policy),
      port: config.port,
      ...(config.security === 'tls' ? { secure: true } : { secure: false, doSTARTTLS: true }),
      ...(named ? { servername: name } : {}),
      tls: {
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        ...(named ? { servername: name } : {}),
        ...(trust === undefined ? {} : { ca: trust.ca }),
      },
      auth: { user: config.user, pass: config.password },
      logger: false,
      disableAutoIdle: true,
      disableCompression: true,
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: 5 * TIMEOUT_MS,
      maxLiteralSize: MESSAGE_MAX_BYTES + 1024 * 1024,
      maxResponseSize: MESSAGE_MAX_BYTES + 2 * 1024 * 1024,
    })
    // Une erreur de socket hors commande ne doit jamais remonter comme une exception non attrapée.
    client.on('error', () => undefined)
    try {
      await client.connect()
      if (config.afterProcessing === 'move') {
        await client.mailboxCreate(config.processedFolder).catch(() => undefined)
      }
      const lock = await client.getMailboxLock(config.folder)
      const mailbox = client.mailbox
      const uidValidity = mailbox === false ? '0' : String(mailbox.uidValidity)

      return new ImapSession(client, config, () => lock.release(), uidValidity)
    } catch (error) {
      await client.logout().catch(() => client.close())
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { serverResponseCode?: unknown }).serverResponseCode === 'NONEXISTENT'
      ) {
        throw new MailboxFolderMissing()
      }
      throw error
    }
  }
