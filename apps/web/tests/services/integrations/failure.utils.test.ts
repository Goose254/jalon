import { describe, expect, it } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import { INTEGRATION_REASONS, integrationErrorKey } from '@/services/integrations/failure.utils'

describe('integrationErrorKey', () => {
  it.each(INTEGRATION_REASONS)('reconnaît le motif %s', (reason: string) => {
    const error = new ApiClientError(400, 'x', { statusCode: 400, reason })

    expect(integrationErrorKey(error)).toBe(reason)
  })

  it('ne reprend jamais le message ni le corps du serveur', () => {
    const error = new ApiClientError(400, 'whsec_secret', {
      message: 'whsec_secret',
      reason: 'host_not_allowed',
    })

    expect(integrationErrorKey(error)).toBe('host_not_allowed')
  })

  it('distingue droits retirés, élément disparu, conflit sans motif et demande invalide', () => {
    expect(integrationErrorKey(new ApiClientError(403, 'x', null))).toBe('forbidden')
    expect(integrationErrorKey(new ApiClientError(404, 'x', null))).toBe('notFound')
    expect(integrationErrorKey(new ApiClientError(409, 'x', null))).toBe('conflict')
    expect(integrationErrorKey(new ApiClientError(400, 'x', null))).toBe('invalid')
  })

  it('retombe sur un échec générique pour un motif inconnu ou une autre erreur', () => {
    expect(integrationErrorKey(new ApiClientError(500, 'x', { reason: 'nouveau_motif' }))).toBe(
      'generic',
    )
    expect(integrationErrorKey(new Error('réseau'))).toBe('generic')
  })
})
