import { describe, expect, it } from 'vitest'

import { ticketSchema } from '../../../src/api-v1/tickets/ticket.dto.js'
import { COMPACT_EXTRA_FIELDS, listTickets } from '../../../src/mcp/tools/ticket-list.tool.js'

describe('jalon_list_tickets : saisie', () => {
  it('offre en `fields` tous les champs de la forme complète, sauf la description et la clé, plus `url`', () => {
    const expected = [
      ...Object.keys(ticketSchema.shape).filter((name) => name !== 'description' && name !== 'key'),
      'url',
    ]

    expect([...COMPACT_EXTRA_FIELDS].sort()).toEqual(expected.sort())
  })

  it('compacte par défaut et refuse une clé inconnue', () => {
    expect(listTickets.input.parse({}).view).toBe('compact')
    expect(listTickets.input.safeParse({ status: 'Done', inconnu: 1 }).success).toBe(false)
    expect(listTickets.input.safeParse({ fields: ['description'] }).success).toBe(false)
    expect(listTickets.input.safeParse({ fields: ['assignee', 'url'] }).success).toBe(true)
  })
})
