import { describe, expect, it } from 'vitest'

import { MailboxFolderMissing, classifyMailboxFailure } from '../../../src/inbound-mail/mailbox.js'
import { AddressRefusal } from '../../../src/outbound/address-policy.js'

const failure = (fields: Record<string, unknown>): Error =>
  Object.assign(
    new Error('NO [AUTHENTICATIONFAILED] imap.example.com: compte jalon refusé'),
    fields,
  )

describe('classe d’un échec de la boîte', () => {
  it.each([
    [new AddressRefusal('private_network'), 'address_refused'],
    [new MailboxFolderMissing(), 'folder_missing'],
    [failure({ authenticationFailed: true }), 'auth_failed'],
    [failure({ serverResponseCode: 'AUTHENTICATIONFAILED' }), 'auth_failed'],
    [failure({ serverResponseCode: 'NONEXISTENT' }), 'folder_missing'],
    [failure({ code: 'ETIMEDOUT' }), 'timeout'],
    [failure({ code: 'CONNECT_TIMEOUT' }), 'timeout'],
    [failure({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }), 'tls_failed'],
    [failure({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }), 'tls_failed'],
    [failure({ code: 'ECONNREFUSED' }), 'unreachable'],
    [failure({ code: 'ENOTFOUND' }), 'unreachable'],
    [failure({}), 'failed'],
    ['une chaîne', 'failed'],
    [null, 'failed'],
  ])('%s', (error, expected) => {
    expect(classifyMailboxFailure(error)).toBe(expected)
  })
})
