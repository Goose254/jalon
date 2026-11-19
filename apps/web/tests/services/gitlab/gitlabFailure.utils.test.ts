import { describe, expect, it } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import {
  GITLAB_REASONS,
  gitlabErrorKey,
  gitlabRefusalDetail,
  gitlabTextKey,
} from '@/services/gitlab/gitlabFailure.utils'

describe('gitlabErrorKey', () => {
  it.each(GITLAB_REASONS)('reconnaît le motif %s', (reason: string) => {
    const error = new ApiClientError(409, 'x', { statusCode: 409, reason })

    expect(gitlabErrorKey(error)).toBe(reason)
  })

  it('ne reprend jamais le message ni le corps du serveur', () => {
    const error = new ApiClientError(502, 'glpat-secret-0042', {
      message: 'glpat-secret-0042',
      reason: 'gitlab_token_rejected',
    })

    expect(gitlabErrorKey(error)).toBe('gitlab_token_rejected')
  })

  it('traduit un refus de droits, un élément disparu et la limite de débit', () => {
    expect(gitlabErrorKey(new ApiClientError(403, 'x', null))).toBe('forbidden')
    expect(gitlabErrorKey(new ApiClientError(404, 'x', null))).toBe('notFound')
    expect(gitlabErrorKey(new ApiClientError(429, 'x', null))).toBe('rateLimited')
  })

  it('retombe sur un échec générique pour un motif inconnu ou une autre erreur', () => {
    expect(gitlabErrorKey(new ApiClientError(409, 'x', { reason: 'nouveau_motif' }))).toBe(
      'generic',
    )
    expect(gitlabErrorKey(new Error('réseau'))).toBe('generic')
  })

  it("lit l'origine et la classe d'un refus d'adresse, et rejette le reste", () => {
    const error = new ApiClientError(409, 'x', {
      reason: 'hook_url_rejected',
      cause: 'unresolved_host',
      origin: 'https://jalon.example.com',
    })

    expect(gitlabRefusalDetail(error)).toEqual({
      origin: 'https://jalon.example.com',
      cause: 'unresolved_host',
    })
    expect(gitlabTextKey(error)).toBe('hook_url_rejected_unresolved_host')
    const odd = new ApiClientError(409, 'x', {
      reason: 'hook_url_rejected',
      cause: 'inconnue',
      origin: 'pas une origine',
    })
    expect(gitlabRefusalDetail(odd)).toEqual({ origin: null, cause: 'other' })
    expect(gitlabTextKey(odd)).toBe('hook_url_rejected')
    expect(gitlabTextKey(new ApiClientError(409, 'x', { reason: 'hook_forbidden' }))).toBe(
      'hook_forbidden',
    )
  })
})
