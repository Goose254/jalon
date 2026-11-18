import { describe, expect, it } from 'vitest'

import { keysOfSystemRole } from '../src/roles.js'
import { WEBHOOK_EVENTS } from '../src/webhooks.js'

describe('webhooks sortants', () => {
  it("la gestion des webhooks est une clé de projet que seul l'administrateur du projet porte", () => {
    expect(keysOfSystemRole('project-admin')).toContain('project.webhooks.manage')
    for (const slug of ['project-viewer', 'project-member', 'project-lead'] as const) {
      expect(keysOfSystemRole(slug)).not.toContain('project.webhooks.manage')
    }
    expect(keysOfSystemRole('instance-admin')).not.toContain('project.webhooks.manage')
  })

  it('les événements sont uniques et nommés ressource.action', () => {
    expect(new Set(WEBHOOK_EVENTS).size).toBe(WEBHOOK_EVENTS.length)
    for (const event of WEBHOOK_EVENTS) {
      expect(event).toMatch(/^[a-z]+\.[a-z]+$/)
    }
  })
})
