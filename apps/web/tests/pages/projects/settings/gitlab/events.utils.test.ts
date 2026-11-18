import { describe, expect, it } from 'vitest'

import { errorCodeOf, kindOf } from '@/pages/projects/settings/gitlab/events/events.utils'

describe('errorCodeOf', () => {
  it.each([
    'shape',
    'gitlab_unreachable',
    'gitlab_server_error',
    'gitlab_rate_limited',
    'gitlab_unauthorized',
    'gitlab_forbidden',
    'internal',
  ])('garde le code connu %s', (code: string) => {
    expect(errorCodeOf(code)).toBe(code)
  })

  it('retombe sur « unknown » pour un code absent ou nouveau', () => {
    expect(errorCodeOf(null)).toBe('unknown')
    expect(errorCodeOf('autre')).toBe('unknown')
  })
})

describe('kindOf', () => {
  it('garde un genre connu et nomme tout autre « unknown »', () => {
    expect(kindOf('merge_request')).toBe('merge_request')
    expect(kindOf('pipeline')).toBe('pipeline')
    expect(kindOf('note')).toBe('unknown')
  })
})
