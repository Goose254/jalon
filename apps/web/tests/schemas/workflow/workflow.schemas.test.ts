import { describe, expect, it } from 'vitest'

import { parseWorkflow, workflowNameSchema } from '@/schemas/workflow/workflow.schemas'

const WORKFLOW = {
  types: [
    {
      id: 't',
      name: 'Bug',
      icon: 'bug',
      color: 'red',
      isEpic: false,
      isSubtask: false,
      position: 0,
      issueCount: 2,
    },
  ],
  statuses: [
    { id: 's', name: 'À faire', category: 'todo', position: 0, issueCount: 1, wipLimit: 5 },
  ],
  transitions: [{ id: 'x', name: 'Aller', fromStatusId: null, toStatusId: 's', roleIds: [] }],
  wipLimitsBlocking: true,
  autoArchiveDays: 30,
}

describe('parseWorkflow', () => {
  it('lit un type sans drapeau de sous-tâche comme un type ordinaire', () => {
    const { isSubtask: _flag, ...legacy } = WORKFLOW.types[0] as Record<string, unknown>

    expect(parseWorkflow({ ...WORKFLOW, types: [legacy] }).types[0]?.isSubtask).toBe(false)
  })

  it('lit la réponse du serveur', () => {
    expect(parseWorkflow(WORKFLOW)).toEqual(WORKFLOW)
  })

  it("une réponse sans durée d'archivage se lit : le projet n'archive pas seul", () => {
    const { autoArchiveDays: _days, ...rest } = WORKFLOW

    expect(parseWorkflow(rest).autoArchiveDays).toBeNull()
  })

  it("une réponse sans limite d'en-cours se lit : aucune limite, jamais bloquante", () => {
    const { wipLimitsBlocking: _blocking, ...rest } = WORKFLOW
    const [status] = WORKFLOW.statuses
    const { wipLimit: _limit, ...bare } = status!
    const parsed = parseWorkflow({ ...rest, statuses: [bare] })

    expect(parsed.wipLimitsBlocking).toBe(false)
    expect(parsed.statuses[0]?.wipLimit).toBeNull()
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
