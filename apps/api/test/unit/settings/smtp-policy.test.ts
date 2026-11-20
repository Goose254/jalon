import { describe, expect, it } from 'vitest'

import { databaseSmtpOptions } from '../../../src/mail/smtp-transport.js'
import { AddressRefusal } from '../../../src/outbound/address-policy.js'

const production = { requireHttps: true, allowPrivateNetworks: false }
const route = (host: string): Parameters<typeof databaseSmtpOptions>[0] => ({
  source: 'database',
  host,
  port: 587,
  security: 'starttls',
  user: 'robot',
  password: 'secret',
})

describe("serveur de courrier saisi dans l'interface, en production", () => {
  it.each(['127.0.0.1', 'localhost', '10.0.0.5', '192.168.1.10', '169.254.169.254', '[::1]'])(
    'refuse %s avant toute connexion',
    async (host) => {
      await expect(databaseSmtpOptions(route(host), production)).rejects.toBeInstanceOf(
        AddressRefusal,
      )
    },
  )

  it("se connecte à l'adresse jugée et garde le nom pour le certificat", async () => {
    const options = await databaseSmtpOptions(route('93.184.216.34'), production)

    expect(options).toMatchObject({
      host: '93.184.216.34',
      port: 587,
      requireTLS: true,
      secure: false,
      tls: { servername: '93.184.216.34' },
    })
  })

  it('traduit le mode de chiffrement choisi', async () => {
    const open = { requireHttps: false, allowPrivateNetworks: true }
    const tls = await databaseSmtpOptions({ ...route('mail.example.com'), security: 'tls' }, open)
    const none = await databaseSmtpOptions({ ...route('mail.example.com'), security: 'none' }, open)

    expect([tls.secure, tls.requireTLS, tls.ignoreTLS]).toEqual([true, false, false])
    expect([none.secure, none.requireTLS, none.ignoreTLS]).toEqual([false, false, true])
    expect(none.host).toBe('mail.example.com')
  })
})
