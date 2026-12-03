import type { PermissionKey } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { issueAccess } from '@/pages/projects/tickets/shared/access.utils'
import type { Issue } from '@/types/issues/issues.types'
import { issue, PEOPLE } from '@tests/e2e/support/ticketsData'

const ticket = (over: object = {}): Issue =>
  issue('p', 'ABC-1', 1, 'Titre', over) as unknown as Issue

const done = { status: { id: 's', name: 'Terminé', category: 'done' as const } }

describe('issueAccess', () => {
  it('donne tout à qui détient issue.edit.any', () => {
    const access = issueAccess(['issue.edit.any'], ticket(), 'autre')

    expect(access.edit).toBe(true)
    expect(access.assign).toBe(true)
    expect(access.removeAnyAttachment).toBe(true)
  })

  it('limite issue.edit.own au déclarant et au responsable', () => {
    const keys: PermissionKey[] = ['issue.edit.own']

    expect(issueAccess(keys, ticket({ reporter: PEOPLE.ada }), PEOPLE.ada.id).edit).toBe(true)
    expect(
      issueAccess(keys, ticket({ reporter: PEOPLE.sam, assignee: PEOPLE.ada }), PEOPLE.ada.id).edit,
    ).toBe(true)
    expect(issueAccess(keys, ticket({ reporter: PEOPLE.sam }), PEOPLE.ada.id).edit).toBe(false)
  })

  it('ne montre rien à un lecteur', () => {
    const access = issueAccess(['project.read'], ticket(), PEOPLE.ada.id)

    expect(Object.values(access).every((allowed: boolean): boolean => !allowed)).toBe(true)
  })

  it('lit les permissions de transition, suppression, commentaire et pièce jointe une à une', () => {
    const access = issueAccess(
      [
        'issue.transition',
        'issue.delete',
        'issue.comment',
        'issue.comment.moderate',
        'issue.attach',
      ],
      ticket(),
      'autre',
    )

    expect(access).toMatchObject({
      transition: true,
      delete: true,
      comment: true,
      moderate: true,
      attach: true,
      edit: false,
    })
  })

  it("n'offre d'archiver qu'un ticket terminé, à qui détient issue.archive et peut le modifier", () => {
    const keys: PermissionKey[] = ['issue.archive', 'issue.edit.any']

    expect(issueAccess(keys, ticket(done), 'autre')).toMatchObject({
      archive: true,
      restore: false,
    })
    expect(issueAccess(keys, ticket(), 'autre').archive).toBe(false)
    expect(issueAccess(['issue.edit.any'], ticket(done), 'autre').archive).toBe(false)
    expect(issueAccess(['issue.archive'], ticket(done), 'autre').archive).toBe(false)
  })

  it('un ticket archivé est en lecture seule : plus de modification, de commentaire ni de pièce jointe, mais une restauration', () => {
    const keys: PermissionKey[] = [
      'issue.archive',
      'issue.edit.any',
      'issue.transition',
      'issue.comment',
      'issue.attach',
      'issue.assign',
    ]

    const access = issueAccess(
      keys,
      ticket({ ...done, archivedAt: '2026-11-20T10:00:00.000Z' }),
      'autre',
    )

    expect(access).toMatchObject({
      edit: false,
      assign: false,
      transition: false,
      comment: false,
      attach: false,
      removeAnyAttachment: false,
      archive: false,
      restore: true,
    })
  })
})
