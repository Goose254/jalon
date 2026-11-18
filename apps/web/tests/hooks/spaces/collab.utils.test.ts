import { COLLAB_CLOSE } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import {
  COLLAB_FAILURES_MAX,
  COLLAB_NO_CODE,
  codeOfTicketStatus,
  decideClose,
  retryDelay,
} from '@/hooks/spaces/collab.utils'

describe('decideClose', () => {
  it.each([
    [COLLAB_CLOSE.unauthenticated, 'signin'],
    [COLLAB_CLOSE.forbidden, 'forbidden'],
    [COLLAB_CLOSE.tooLarge, 'tooLarge'],
    [1009, 'tooLarge'],
  ])('arrête sur le code %i : %s', (code: number, reason: string) => {
    expect(decideClose(code, 1)).toEqual({ kind: 'stop', reason })
  })

  it("reconnecte en lecture sur la perte du droit d'écriture", () => {
    expect(decideClose(COLLAB_CLOSE.readOnlyRequired, 1)).toEqual({ kind: 'readOnly' })
  })

  it('réessaie plus tard avec un délai quand le serveur est plein ou sans code', () => {
    expect(decideClose(COLLAB_CLOSE.busy, 1)).toEqual({ kind: 'backoff' })
    expect(decideClose(COLLAB_NO_CODE, 1)).toEqual({ kind: 'backoff' })
  })

  it('laisse le fournisseur se reconnecter pour les autres codes', () => {
    expect(decideClose(1006, 1)).toEqual({ kind: 'auto' })
    expect(decideClose(1001, 2)).toEqual({ kind: 'auto' })
    expect(decideClose(COLLAB_CLOSE.timeout, 1)).toEqual({ kind: 'auto' })
  })

  it("arrête après trop d'échecs de suite", () => {
    expect(decideClose(1006, COLLAB_FAILURES_MAX)).toEqual({ kind: 'stop', reason: 'unavailable' })
    expect(decideClose(COLLAB_CLOSE.busy, COLLAB_FAILURES_MAX)).toEqual({
      kind: 'stop',
      reason: 'unavailable',
    })
  })
})

describe('retryDelay', () => {
  it('double à chaque échec et reste borné', () => {
    expect(retryDelay(1)).toBe(2_000)
    expect(retryDelay(2)).toBe(4_000)
    expect(retryDelay(3)).toBe(8_000)
    expect(retryDelay(20)).toBe(30_000)
  })
})

describe('codeOfTicketStatus', () => {
  it('traduit le refus de la route du billet en code de fermeture', () => {
    expect(codeOfTicketStatus(401)).toBe(COLLAB_CLOSE.unauthenticated)
    expect(codeOfTicketStatus(403)).toBe(COLLAB_CLOSE.forbidden)
    expect(codeOfTicketStatus(404)).toBe(COLLAB_CLOSE.forbidden)
    expect(codeOfTicketStatus(500)).toBe(COLLAB_NO_CODE)
    expect(codeOfTicketStatus(0)).toBe(COLLAB_NO_CODE)
  })
})
