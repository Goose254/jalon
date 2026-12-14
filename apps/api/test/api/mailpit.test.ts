import { connect } from 'node:net'

import { describe, expect, it } from 'vitest'

import { fr } from '../../src/i18n/messages.fr.js'
import type { MailConfigService } from '../../src/mail/mail-config.service.js'
import { invitationMail } from '../../src/mail/mail.templates.js'
import { SmtpTransport } from '../../src/mail/smtp-transport.js'

const SMTP_PORT = Number(process.env['MAILPIT_SMTP_PORT'] ?? '1025')
const UI_PORT = Number(process.env['MAILPIT_UI_PORT'] ?? '8028')

const isReachable = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = connect({ host: '127.0.0.1', port, timeout: 500 })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
  })

const mailpitUp = (await isReachable(SMTP_PORT)) && (await isReachable(UI_PORT))

type MailpitMessage = { ID: string; Subject: string; Snippet: string }

/** Test facultatif : il ne tourne que si Mailpit répond sur les ports SMTP et web de développement. */
describe.skipIf(!mailpitUp)('envoi réel vers Mailpit', () => {
  it("remet le courriel d'invitation, lien compris, puis le supprime", async () => {
    const to = `mailpit-${Date.now()}@example.test`
    const link = `http://localhost:5180/invitation/${'a'.repeat(43)}`
    const config = {
      route: () => Promise.resolve({ source: 'environment', url: `smtp://127.0.0.1:${SMTP_PORT}` }),
    } as unknown as MailConfigService
    const transport = new SmtpTransport(config, { requireHttps: false, allowPrivateNetworks: true })
    const context = {
      instanceName: 'Jalon',
      language: 'fr' as const,
      messages: fr,
      formatDate: (date: Date) => date.toISOString(),
      preferencesUrl: 'http://localhost/compte/notifications',
    }

    await transport.send({
      ...invitationMail(to, link, new Date(Date.now() + 3600_000), context),
      from: 'Jalon <jalon@localhost>',
    })

    const base = `http://127.0.0.1:${UI_PORT}/api/v1`
    const found = (await (
      await fetch(`${base}/search?query=${encodeURIComponent(`to:${to}`)}`)
    ).json()) as {
      messages: MailpitMessage[]
    }
    expect(found.messages).toHaveLength(1)
    expect(found.messages[0]?.Subject).toBe('Invitation à rejoindre Jalon')
    const detail = (await (await fetch(`${base}/message/${found.messages[0]!.ID}`)).json()) as {
      Text: string
    }
    expect(detail.Text).toContain(link)
    await fetch(`${base}/messages`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ IDs: [found.messages[0]!.ID] }),
    })
  })
})
