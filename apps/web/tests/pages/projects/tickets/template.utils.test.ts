import type { Document } from '@jalon/editor'
import { describe, expect, it } from 'vitest'

import type { TemplateTrace, TicketForm } from '@/pages/projects/tickets/create/create.types'
import {
  EMPTY_TRACE,
  applyTemplate,
  defaultTemplateOf,
  replacesTypedContent,
  templatesOfType,
} from '@/pages/projects/tickets/create/template.utils'
import type { IssueTemplate } from '@/types/templates/templates.types'

const doc = (text: string): Document =>
  ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  }) as Document

const BUG: IssueTemplate = {
  id: 'bug',
  name: 'Anomalie',
  summary: '',
  typeId: 'ty-bug',
  titlePrefix: '[Bug] ',
  description: doc('Étapes'),
  priority: 'high',
  labels: ['qa'],
  isDefault: true,
  position: 0,
}

const INCIDENT: IssueTemplate = {
  ...BUG,
  id: 'incident',
  name: 'Incident',
  titlePrefix: '[Incident] ',
  description: null,
  priority: null,
  labels: ['prod'],
  isDefault: false,
  position: 1,
}

const STORY: IssueTemplate = { ...INCIDENT, id: 'story', typeId: 'ty-story', isDefault: false }

const form = (patch: Partial<TicketForm> = {}): TicketForm => ({
  typeId: 'ty-bug',
  title: '',
  description: { document: null, empty: true },
  priority: 'medium',
  assigneeId: '',
  parentId: '',
  dueDate: '',
  points: '',
  fixVersionId: '',
  sprintId: '',
  epicColor: null,
  labels: [],
  custom: {},
  ...patch,
})

/** Formulaire et trace juste après l'application du modèle Anomalie sur un formulaire neuf. */
const afterBug = (): { form: TicketForm; trace: TemplateTrace } => {
  const applied = applyTemplate(form(), EMPTY_TRACE, BUG, false)

  return { form: form(applied.patch), trace: applied.trace }
}

describe('modèles du formulaire de création', () => {
  it('range les modèles par type et trouve le défaut du type', () => {
    expect(templatesOfType([BUG, STORY, INCIDENT], 'ty-bug')).toEqual([BUG, INCIDENT])
    expect(defaultTemplateOf([BUG, STORY], 'ty-bug')).toBe(BUG)
    expect(defaultTemplateOf([BUG, STORY], 'ty-story')).toBeNull()
  })

  it('remplit un formulaire neuf avec le modèle et note ce qu il a fourni', () => {
    const applied = applyTemplate(form(), EMPTY_TRACE, BUG, false)

    expect(applied.patch).toEqual({
      title: '[Bug] ',
      description: { document: doc('Étapes'), empty: false },
      priority: 'high',
      labels: ['qa'],
    })
    expect(applied.trace).toEqual({
      templateId: 'bug',
      priority: 'high',
      labels: ['qa'],
      titleEdited: false,
      descriptionEdited: false,
    })
    expect(applied.descriptionReplaced).toBe(true)
  })

  it.each<[string, Partial<TicketForm>, Partial<TemplateTrace>, IssueTemplate | null, boolean]>([
    ['rien de saisi', {}, {}, INCIDENT, false],
    ['titre saisi, autre préfixe', { title: '[Bug] Crash' }, { titleEdited: true }, INCIDENT, true],
    ['titre saisi, même préfixe', { title: '[Incident] ' }, { titleEdited: true }, INCIDENT, false],
    [
      'description saisie',
      { description: { document: doc('à moi'), empty: false } },
      { descriptionEdited: true },
      INCIDENT,
      true,
    ],
    [
      'description saisie puis vidée, modèle sans description',
      { description: { document: doc(''), empty: true } },
      { descriptionEdited: true },
      INCIDENT,
      false,
    ],
    ['titre saisi, « Aucun modèle »', { title: '[Bug] Crash' }, { titleEdited: true }, null, true],
    [
      'priorité et étiquettes changées seulement',
      { priority: 'low', labels: ['x'] },
      {},
      null,
      false,
    ],
  ])('demande confirmation selon le contenu saisi : %s', (_name, patch, trace, next, expected) => {
    const start = afterBug()

    expect(
      replacesTypedContent({ ...start.form, ...patch }, { ...start.trace, ...trace }, next),
    ).toBe(expected)
  })

  it('remplace le titre et la description quand la personne confirme', () => {
    const start = afterBug()
    const typed: TicketForm = {
      ...start.form,
      title: '[Bug] Crash',
      description: { document: doc('à moi'), empty: false },
    }
    const trace: TemplateTrace = { ...start.trace, titleEdited: true, descriptionEdited: true }

    const applied = applyTemplate(typed, trace, INCIDENT, false)

    expect(applied.patch.title).toBe('[Incident] ')
    expect(applied.patch.description).toEqual({ document: null, empty: true })
    expect(applied.trace.titleEdited).toBe(false)
    expect(applied.descriptionReplaced).toBe(true)
  })

  it('garde le titre et la description saisis et applique le reste quand la personne refuse', () => {
    const start = afterBug()
    const typed: TicketForm = {
      ...start.form,
      title: '[Bug] Crash',
      description: { document: doc('à moi'), empty: false },
    }
    const trace: TemplateTrace = { ...start.trace, titleEdited: true, descriptionEdited: true }

    const applied = applyTemplate(typed, trace, INCIDENT, true)

    expect(applied.patch).toEqual({ priority: 'medium', labels: ['prod'] })
    expect(applied.trace).toMatchObject({
      templateId: 'incident',
      titleEdited: true,
      descriptionEdited: true,
    })
    expect(applied.descriptionReplaced).toBe(false)
  })

  it('« Aucun modèle » retire ce que le modèle avait fourni et garde ce que la personne a changé', () => {
    const start = afterBug()
    const changed: TicketForm = { ...start.form, priority: 'lowest', labels: ['qa', 'à moi'] }

    const applied = applyTemplate(changed, start.trace, null, false)

    expect(applied.patch).toEqual({
      title: '',
      description: { document: null, empty: true },
      priority: 'lowest',
      labels: ['à moi'],
    })
    expect(applied.trace).toEqual(EMPTY_TRACE)
  })

  it('suit la priorité du modèle tant que la personne ne l a pas changée, et ne double pas une étiquette', () => {
    const start = afterBug()
    const changed: TicketForm = { ...start.form, labels: ['qa', 'PROD'] }

    const applied = applyTemplate(changed, start.trace, INCIDENT, false)

    expect(applied.patch.priority).toBe('medium')
    expect(applied.patch.labels).toEqual(['prod'])
  })
})
