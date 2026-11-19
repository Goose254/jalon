import { describe, expect, it, vi } from 'vitest'

import { GitlabRequestError } from '../../../src/gitlab/client/gitlab-errors.js'
import { GitlabRequester } from '../../../src/gitlab/client/gitlab-request.js'
import { classifyHookRejection } from '../../../src/gitlab/client/hook-rejection.js'

describe('classement du refus d une adresse de webhook', () => {
  it('range les formules de GitLab dans un ensemble fermé', () => {
    const cases: [string, string][] = [
      [
        '{"message":{"url":["is blocked: Requests to localhost are not allowed"]}}',
        'local_address',
      ],
      [
        '{"message":{"url":["is blocked: Requests to the local network are not allowed"]}}',
        'local_address',
      ],
      ['{"message":{"url":["is blocked: Host cannot be resolved or invalid"]}}', 'unresolved_host'],
      ['{"message":{"url":["is blocked: URI is invalid"]}}', 'invalid_url'],
      ['{"message":{"url":["is blocked: Only allowed schemes are http, https"]}}', 'invalid_url'],
      ['{"message":{"url":["must be a valid URL"]}}', 'invalid_url'],
      ['{"message":"forced failure"}', 'other'],
      ['', 'other'],
    ]
    for (const [body, expected] of cases) {
      expect(classifyHookRejection(body), body).toBe(expected)
    }
  })
})

describe('lecture du refus à la création d un webhook', () => {
  const requester = (status: number, body: string) =>
    new GitlabRequester({
      baseUrl: 'http://127.0.0.1:9',
      token: 'glpat-unit-test-token',
      policy: { requireHttps: false, allowPrivateNetworks: true },
      fetchImpl: vi.fn().mockResolvedValue(new Response(body, { status })) as never,
      sleep: () => Promise.resolve(),
      requestsPerSecond: 1000,
    })

  it('classe un 422 et un 400 sur la création d un webhook, sans garder le texte', async () => {
    for (const status of [400, 422]) {
      const error = await requester(
        status,
        '{"message":{"url":["is blocked: Requests to localhost are not allowed"]}}',
      )
        .json('POST', '/projects/7/hooks', { body: {} })
        .catch((caught: unknown) => caught)

      expect(error).toBeInstanceOf(GitlabRequestError)
      expect(error).toMatchObject({ failure: 'rejected', hookRejection: 'local_address' })
      expect((error as Error).message).not.toMatch(/localhost|blocked/)
    }
  })

  it('ne lit pas le corps d un 422 ailleurs que sur la création d un webhook', async () => {
    const error = await requester(422, '{"message":"x"}')
      .json('POST', '/projects/7/merge_requests', { body: {} })
      .catch((caught: unknown) => caught)

    expect(error).toMatchObject({ failure: 'rejected', hookRejection: undefined })
  })
})
