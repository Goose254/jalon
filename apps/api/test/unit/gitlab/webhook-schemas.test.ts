import { describe, expect, it } from 'vitest'

import { GitlabShapeError } from '../../../src/gitlab/client/gitlab-errors.js'
import { parseGitlabTime } from '../../../src/gitlab/client/gitlab-time.js'
import { parseWebhook } from '../../../src/gitlab/events/webhook-schemas.js'
import { deliveryIdOf } from '../../../src/gitlab/hooks/hook-receiver.service.js'

const project = { id: 7, web_url: 'https://gitlab.example.com/group/app' }

describe('charges de webhook GitLab', () => {
  it('lit les deux formes de date de GitLab', () => {
    expect(parseGitlabTime('2026-03-02T10:00:00.000Z')?.toISOString()).toBe(
      '2026-03-02T10:00:00.000Z',
    )
    expect(parseGitlabTime('2016-08-12 15:23:28 UTC')?.toISOString()).toBe(
      '2016-08-12T15:23:28.000Z',
    )
    expect(parseGitlabTime('2017-06-19T14:39:53-07:00')?.toISOString()).toBe(
      '2017-06-19T21:39:53.000Z',
    )
    expect(parseGitlabTime('pas une date')).toBeNull()
  })

  it('tolère les champs inconnus et normalise une demande de fusion', () => {
    const parsed = parseWebhook('merge_request', {
      object_kind: 'merge_request',
      champ_futur: [1, 2],
      user: { id: 5, extra: true },
      project,
      object_attributes: {
        iid: 3,
        title: 'T',
        state: 'opened',
        source_branch: 's',
        target_branch: 't',
        updated_at: '2026-03-02T10:00:00.000Z',
        action: 'unconnu',
      },
    })

    expect(parsed).toMatchObject({
      gitlabProjectId: 7,
      event: {
        kind: 'merge_request',
        iid: 3,
        action: 'other',
        actorId: 5,
        description: '',
        url: null,
      },
    })
  })

  it('reconnaît création et suppression d une branche ou d une étiquette, et ignore les autres références', () => {
    const push = (ref: string, after: string) =>
      parseWebhook('push', { before: 'a', after, ref, project, commits: [] })

    expect(push('refs/heads/x', '0'.repeat(40))).toMatchObject({
      event: { deleted: true, branch: 'x' },
    })
    expect(push('refs/heads/x', 'b'.repeat(40))).toMatchObject({ event: { deleted: false } })
    expect(push('refs/for/x', 'b')).toBeNull()
    expect(
      parseWebhook('tag_push', { after: '0'.repeat(40), ref: 'refs/tags/v1', project }),
    ).toMatchObject({ event: { kind: 'tag', tag: 'v1', deleted: true } })
    expect(parseWebhook('issue', {})).toBeNull()
  })

  it('nomme le champ fautif par son chemin, sans valeur', () => {
    let error: unknown
    try {
      parseWebhook('pipeline', { object_attributes: { id: 'valeur-secrete', ref: 'r' }, project })
    } catch (caught) {
      error = caught
    }

    expect(error).toBeInstanceOf(GitlabShapeError)
    const shape = error as GitlabShapeError
    expect(shape.paths).toContain('object_attributes.id')
    expect(shape.paths).toContain('object_attributes.sha')
    expect(shape.message).not.toContain('valeur-secrete')
  })

  it('identifie une livraison par son en-tête stable, à défaut par l empreinte du corps', () => {
    const body = Buffer.from('{"a":1}')

    expect(deliveryIdOf({ idempotencyKey: 'k1' }, body)).toBe('k1')
    expect(deliveryIdOf({ webhookId: 'w1', eventUuid: 'e1' }, body)).toBe('w1')
    expect(deliveryIdOf({ eventUuid: 'e1' }, body)).toMatch(/^event:e1:[0-9a-f]{16}$/)
    expect(deliveryIdOf({}, body)).toMatch(/^body:[0-9a-f]{64}$/)
    expect(deliveryIdOf({}, body)).toBe(deliveryIdOf({ idempotencyKey: '' }, body))
    expect(deliveryIdOf({}, Buffer.from('{"a":2}'))).not.toBe(deliveryIdOf({}, body))
  })
})
