import type { Request } from 'express'
import { describe, expect, it } from 'vitest'

import { clientAddress } from '../../../src/security/client-address.js'

const requestWith = (socket: string | undefined, forwarded?: string | string[]): Request =>
  ({
    socket: { remoteAddress: socket },
    headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
  }) as unknown as Request

describe('clientAddress', () => {
  it('sans relais de confiance, ignore X-Forwarded-For même renseigné', () => {
    const request = requestWith('203.0.113.9', '198.51.100.1, 10.0.0.1')

    expect(clientAddress(request, 0)).toBe('203.0.113.9')
  })

  it('prend la n-ième adresse en partant de la droite', () => {
    const request = requestWith('10.0.0.2', '198.51.100.77, 203.0.113.5, 10.0.0.1')

    expect(clientAddress(request, 1)).toBe('10.0.0.1')
    expect(clientAddress(request, 2)).toBe('203.0.113.5')
    expect(clientAddress(request, 3)).toBe('198.51.100.77')
  })

  it("une adresse forgée par le client à gauche n'est jamais choisie avec un relais", () => {
    const request = requestWith('10.0.0.2', '1.2.3.4, 203.0.113.5')

    expect(clientAddress(request, 1)).toBe('203.0.113.5')
  })

  it('retombe sur la socket quand la liste est trop courte, absente ou illisible', () => {
    expect(clientAddress(requestWith('10.0.0.2', '203.0.113.5'), 2)).toBe('10.0.0.2')
    expect(clientAddress(requestWith('10.0.0.2'), 1)).toBe('10.0.0.2')
    expect(clientAddress(requestWith('10.0.0.2', 'pas-une-adresse'), 1)).toBe('10.0.0.2')
    expect(clientAddress(requestWith('10.0.0.2', ''), 1)).toBe('10.0.0.2')
  })

  it('joint plusieurs en-têtes et normalise une adresse IPv4 mappée', () => {
    expect(clientAddress(requestWith('::ffff:10.0.0.2', ['1.1.1.1', '203.0.113.5']), 1)).toBe(
      '203.0.113.5',
    )
    expect(clientAddress(requestWith('::ffff:10.0.0.2'), 0)).toBe('10.0.0.2')
  })

  it('renvoie null sans adresse de socket', () => {
    expect(clientAddress(requestWith(undefined), 0)).toBeNull()
  })
})
