import type { AutomationAction, AutomationConditions, AutomationTrigger } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { ruleSentence } from '@/pages/projects/settings/automation/automation.sentence'
import type {
  SentenceContext,
  SentenceT,
} from '@/pages/projects/settings/automation/automation.types'

const t = i18n.getFixedT('fr', ['projectSettings', 'tickets']) as unknown as SentenceT

const CONTEXT: SentenceContext = {
  statuses: [
    { id: 's-todo', name: 'À faire' },
    { id: 's-done', name: 'Terminé' },
  ],
  types: [
    { id: 'ty-bug', name: 'Bug' },
    { id: 'ty-task', name: 'Tâche' },
  ],
  people: [{ id: 'u-ada', displayName: 'Ada Lovelace' }],
}

const sentence = (
  trigger: AutomationTrigger,
  actions: AutomationAction[],
  conditions: AutomationConditions = {},
): string =>
  // Les guillemets tiennent leur contenu par des espaces insécables ; la comparaison les lit comme des espaces.
  ruleSentence(t, { trigger, conditions, actions }, CONTEXT).replace(/\u00a0/g, ' ')

describe('phrase d une règle', () => {
  it.each<[string, AutomationTrigger, AutomationAction[], AutomationConditions, string]>([
    [
      "l'exemple de la documentation",
      { type: 'issue.transitioned', toStatusId: 's-done', toCategory: null },
      [
        { type: 'assign', to: 'nobody', userId: null },
        { type: 'label.add', label: 'livré' },
      ],
      {},
      "Quand un ticket passe à « Terminé », assigner à personne et ajouter l'étiquette « livré ».",
    ],
    [
      'une création avec ses conditions',
      { type: 'issue.created' },
      [{ type: 'assign', to: 'lead', userId: null }],
      { typeIds: ['ty-bug', 'ty-task'], priorities: ['high', 'highest'], unassigned: true },
      "Quand un ticket est créé, si le type est « Bug » ou « Tâche », la priorité est haute ou très haute et personne n'est attribué, assigner au responsable du projet.",
    ],
    [
      'une catégorie visée et trois actions',
      { type: 'issue.transitioned', toStatusId: null, toCategory: 'done' },
      [
        { type: 'priority', priority: 'low' },
        { type: 'comment', text: 'Merci' },
        { type: 'notify', to: 'user', userId: 'u-ada' },
      ],
      { subtask: false },
      "Quand un ticket passe dans la catégorie « Terminé », si ce n'est pas une sous-tâche, mettre la priorité à basse, ajouter un commentaire et prévenir Ada Lovelace.",
    ],
    [
      'un changement de statut quelconque',
      { type: 'issue.transitioned', toStatusId: null, toCategory: null },
      [{ type: 'label.remove', label: 'bloqué' }],
      { label: 'client', categories: ['todo', 'in_progress'] },
      "Quand un ticket change de statut, si le ticket porte l'étiquette « client » et le statut est dans la catégorie À faire ou En cours, retirer l'étiquette « bloqué ».",
    ],
    [
      'les sous-tâches terminées',
      { type: 'subtasks.done' },
      [{ type: 'transition', statusId: 's-done' }],
      {},
      "Quand toutes les sous-tâches d'un ticket sont terminées, passer à « Terminé ».",
    ],
    [
      'une attribution',
      { type: 'issue.assigned' },
      [{ type: 'notify', to: 'assignee', userId: null }],
      { subtask: true },
      "Quand l'attribution d'un ticket change, si c'est une sous-tâche, prévenir la personne attribuée.",
    ],
    [
      'un ticket sans changement',
      { type: 'issue.stale', days: 14 },
      [{ type: 'due', days: 0 }],
      {},
      "Quand un ticket n'a pas changé depuis 14 jours, fixer l'échéance à aujourd'hui.",
    ],
    [
      'une échéance qui approche, au singulier',
      { type: 'issue.due', when: 'before', days: 1 },
      [{ type: 'notify', to: 'lead', userId: null }],
      {},
      "Quand l'échéance d'un ticket est dans 1 jour ou moins, prévenir le responsable du projet.",
    ],
    [
      'une échéance dépassée',
      { type: 'issue.due', when: 'after', days: 3 },
      [{ type: 'due', days: 7 }],
      {},
      "Quand l'échéance d'un ticket est dépassée de 3 jours, fixer l'échéance dans 7 jours.",
    ],
    [
      'des références disparues',
      { type: 'issue.transitioned', toStatusId: 's-gone', toCategory: null },
      [
        { type: 'assign', to: 'user', userId: 'u-gone' },
        { type: 'transition', statusId: 's-gone' },
      ],
      { typeIds: ['ty-gone'] },
      'Quand un ticket passe à un statut supprimé, si le type est un type supprimé, assigner à une personne retirée et passer à un statut supprimé.',
    ],
  ])('%s', (_label, trigger, actions, conditions, expected) => {
    expect(sentence(trigger, actions, conditions)).toBe(expected)
  })

  it('sans action complète, la phrase le dit', () => {
    expect(sentence({ type: 'issue.created' }, [])).toBe('Quand un ticket est créé, ne rien faire.')
  })
})
