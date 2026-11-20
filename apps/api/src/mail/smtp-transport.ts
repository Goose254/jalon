// -- Imports bibliothèques --
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

import { createTransport } from 'nodemailer'
import type SMTPTransport from 'nodemailer/lib/smtp-transport'

// -- Imports internes --
import type { MailConfigService, MailRoute } from './mail-config.service.js'
import { classifyMailFailure } from './mail-failure.js'
import type { MailContent, MailTransport } from './mail.types.js'
import { AddressRefusal, checkResolvedHost, isInternalAddress } from '../outbound/address-policy.js'
import type { AddressPolicy } from '../outbound/address-policy.js'

const TIMEOUT_MS = 10_000

/**
 * Options de connexion pour un serveur réglé dans l'interface. L'hôte est jugé par la politique d'adresse puis la
 * connexion se fait à l'adresse jugée, le nom ne servant plus qu'à vérifier le certificat : un nom qui se résoudrait
 * autrement entre le contrôle et la connexion n'est pas suivi.
 */
export const databaseSmtpOptions = async (
  route: Extract<MailRoute, { source: 'database' }>,
  policy: AddressPolicy,
): Promise<SMTPTransport.Options> => {
  await checkResolvedHost(route.host, policy)
  let host = route.host.replace(/^\[|\]$/g, '')
  if (!policy.allowPrivateNetworks && isIP(host) === 0) {
    const [first] = await lookup(host, { all: true })
    if (first === undefined || isInternalAddress(first.address)) {
      throw new AddressRefusal('private_network')
    }
    host = first.address
  }

  return {
    host,
    port: route.port,
    secure: route.security === 'tls',
    requireTLS: route.security === 'starttls',
    ignoreTLS: route.security === 'none',
    tls: { servername: route.host.replace(/^\[|\]$/g, '') },
    auth: route.user === null ? undefined : { user: route.user, pass: route.password ?? '' },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  }
}

/** Transport SMTP porté par nodemailer, dont le serveur est relu dans les réglages à chaque envoi. */
export class SmtpTransport implements MailTransport {
  constructor(
    private readonly config: MailConfigService,
    private readonly policy: AddressPolicy,
  ) {}

  async configured(): Promise<boolean> {
    return (await this.config.route()) !== null
  }

  classify = classifyMailFailure

  async send(message: MailContent & { from: string }): Promise<void> {
    const route = await this.config.route()
    if (route === null) {
      throw new MailNotConfiguredError()
    }
    const transporter = createTransport(
      route.source === 'environment' ? route.url : await databaseSmtpOptions(route, this.policy),
    )
    try {
      await transporter.sendMail(message)
    } finally {
      transporter.close()
    }
  }
}

/** Aucun serveur de courrier n'est réglé. */
export class MailNotConfiguredError extends Error {
  constructor() {
    super('courrier non configuré')
    this.name = 'MailNotConfiguredError'
  }
}
