import { describe, expect, it } from 'vitest'

import { parseWorkflow, workflowNameSchema } from '@/schemas/workflow/workflow.schemas'

const WORKFLOW = {
  types: [
    { id: 't', name: 'Bug', icon: 'bug', color: 'red', isEpic: false, position: 0, issueCount: 2 },
  ],
  statuses: [{ id: 's', name: 'À faire', category: 'todo', position: 0, issueCount: 1 }],
  transitions: [{ id: 'x', name: 'Aller', fromStatusId: null, toStatusId: 's', roleIds: [] }],
}

describe('parseWorkflow', () => {
  it('lit la réponse du serveur', () => {
    expect(parseWorkflow(WORKFLOW)).toEqual(WORKFLOW)
  })

  it('refuse une catégorie inconnue ou un champ manquant', () => {
    expect(() =>
      parseWorkflow({ ...WORKFLOW, statuses: [{ ...WORKFLOW.statuses[0], category: 'archived' }] }),
    ).toThrow()
    expect(() => parseWorkflow({ ...WORKFLOW, transitions: [{ id: 'x' }] })).toThrow()
  })
})

describe('workflowNameSchema', () => {
  it('coupe les espaces et borne la longueur à 60', () => {
    expect(workflowNameSchema.parse('  En cours ')).toBe('En cours')
    expect(workflowNameSchema.safeParse('   ').success).toBe(false)
    expect(workflowNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
  })
})
