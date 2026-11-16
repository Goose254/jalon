import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import { parseAuditPage } from '@/schemas/admin/audit.schemas'
import { parseUsersResponse } from '@/schemas/admin/users.schemas'
import { ALL_USERS, COUNTS, auditEvent } from '@tests/utils/adminFixtures'

describe("schémas d'administration", () => {
  it('lit une liste de comptes et ignore les champs inconnus', () => {
    const parsed = parseUsersResponse({ users: ALL_USERS, counts: COUNTS, extra: true })

    expect(parsed.users).toHaveLength(4)
    expect(parsed.counts.active).toBe(2)
  })

  it('refuse un statut inconnu en nommant le champ', () => {
    const broken = { users: [{ ...ALL_USERS[0], status: 'ghost' }], counts: COUNTS }

    expect(() => parseUsersResponse(broken)).toThrow(ZodError)
    expect(() => parseUsersResponse(broken)).toThrow(/"users",\s*0,\s*"status"/)
  })

  it("refuse une réponse qui n'est pas un objet", () => {
    expect(() => parseUsersResponse(null)).toThrow(ZodError)
  })

  it('accepte une action inconnue et un auteur absent dans le journal', () => {
    const page = parseAuditPage({
      events: [auditEvent(1, { action: 'future.unknown', actor: null })],
      nextCursor: null,
    })

    expect(page.events[0]?.action).toBe('future.unknown')
    expect(page.events[0]?.actor).toBeNull()
  })
})
