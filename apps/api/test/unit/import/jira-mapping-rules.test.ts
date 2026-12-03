import { describe, expect, it } from 'vitest'

import { Findings } from '../../../src/import/jira/findings.js'
import {
  classifyFields,
  readableValue,
  toCustomValue,
} from '../../../src/import/jira/jira-fields.js'
import { planStatuses } from '../../../src/import/jira/jira-match.js'
import { planProject } from '../../../src/import/jira/jira-plan.js'
import type { PlanInput } from '../../../src/import/jira/jira-plan.js'
import type { ImportIssue } from '../../../src/import/jira/jira-types.js'
import { mapHistory } from '../../../src/import/jira/map-history.js'
import { People } from '../../../src/import/jira/people.js'
import { mapPriority } from '../../../src/import/jira/priorities.js'

const CONTEXT = {
  mapUser: () => null,
  projectKeys: new Set<string>(),
  siteOrigin: 'https://your-site.atlassian.net',
}
const CUSTOM = 'com.atlassian.jira.plugin.system.customfieldtypes'

describe('mapPriority', () => {
  it('apparie par nom sans tenir compte de la casse, et rend medium pour un nom inconnu en le signalant', () => {
    expect(mapPriority('Highest')).toEqual({ priority: 'highest', known: true })
    expect(mapPriority(' low ')).toEqual({ priority: 'low', known: true })
    expect(mapPriority('Blocker')).toEqual({ priority: 'medium', known: false })
    expect(mapPriority(null)).toEqual({ priority: 'medium', known: true })
  })
})

describe('classifyFields et toCustomValue', () => {
  const classes = classifyFields([
    {
      id: 'f1',
      name: 'Points',
      custom: true,
      schema: { type: 'number', custom: `${CUSTOM}:float` },
    },
    {
      id: 'f2',
      name: 'Choice',
      custom: true,
      schema: { type: 'option', custom: `${CUSTOM}:radiobuttons` },
    },
    {
      id: 'f3',
      name: 'Many',
      custom: true,
      schema: { type: 'array', items: 'option', custom: `${CUSTOM}:multicheckboxes` },
    },
    {
      id: 'f4',
      name: 'Cascade',
      custom: true,
      schema: { type: 'option-with-child', custom: `${CUSTOM}:cascadingselect` },
    },
    { id: 'f5', name: 'Link', custom: true, schema: { type: 'string', custom: `${CUSTOM}:url` } },
    {
      id: 'f6',
      name: 'Rank',
      custom: true,
      schema: { type: 'any', custom: 'com.pyxis.greenhopper.jira:gh-lexo-rank' },
    },
    { id: 'summary', name: 'Summary', custom: false, schema: { type: 'string' } },
  ])

  it('ne garde que les champs personnalisés et leur donne un genre ou une raison', () => {
    expect([...classes.keys()]).toEqual(['f1', 'f2', 'f3', 'f4', 'f5', 'f6'])
    expect(classes.get('f1')).toMatchObject({ kind: 'number' })
    expect(classes.get('f2')).toMatchObject({ kind: 'select' })
    expect(classes.get('f3')).toMatchObject({ kind: 'multi_select' })
    expect(classes.get('f4')).toMatchObject({ skip: 'unsupported', describe: 'cascadingselect' })
    expect(classes.get('f5')).toMatchObject({ kind: 'text' })
    expect(classes.get('f6')).toMatchObject({ skip: 'rank' })
  })

  it('met chaque valeur au format de Jalon, ou la refuse', () => {
    expect(toCustomValue('number', '3.5', CONTEXT)).toBe(3.5)
    expect(toCustomValue('number', 'abc', CONTEXT)).toBeNull()
    expect(toCustomValue('date', '2024-05-01T10:00:00.000+0000', CONTEXT)).toBe('2024-05-01')
    expect(toCustomValue('date', 'demain', CONTEXT)).toBeNull()
    expect(toCustomValue('text', '  ', CONTEXT)).toBeNull()
    expect(toCustomValue('text', 'x'.repeat(600), CONTEXT)).toHaveLength(500)
    expect(toCustomValue('select', { value: 'A', id: '1' }, CONTEXT)).toBe('A')
    expect(toCustomValue('select', 12, CONTEXT)).toBeNull()
    expect(
      toCustomValue('multi_select', [{ value: 'a' }, { value: 'A' }, { value: 'b' }], CONTEXT),
    ).toEqual(['a', 'b'])
    expect(toCustomValue('multi_select', [], CONTEXT)).toBeNull()
    expect(
      toCustomValue(
        'long_text',
        {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'riche' }] }],
        },
        CONTEXT,
      ),
    ).toBe('riche')
    expect(toCustomValue('long_text', 'brut', CONTEXT)).toBe('brut')
  })

  it('lit en texte la valeur d un champ sans équivalent', () => {
    expect(readableValue({ displayName: 'Alice Martin', accountId: 'x' }, CONTEXT)).toBe(
      'Alice Martin',
    )
    expect(readableValue([{ name: 'Sprint 1' }, { name: 'Sprint 2' }], CONTEXT)).toBe(
      'Sprint 1, Sprint 2',
    )
    expect(readableValue({ weird: true }, CONTEXT)).toBe('')
    expect(readableValue(7, CONTEXT)).toBe('7')
  })
})

describe('mapHistory', () => {
  it('garde les champs connus et préfixe les autres par jira:', () => {
    const people = new People(new Map([['acc-1', 'user-1']]))
    const findings = new Findings()
    const rows = mapHistory(
      [
        {
          id: '1',
          author: { accountId: 'acc-1', displayName: 'Alice' },
          created: '2024-01-02T03:04:05.000+0100',
          items: [
            { field: 'status', fromString: 'To Do', toString: 'Done' },
            { field: 'priority', fromString: 'High', toString: 'Blocker' },
            { field: 'assignee', from: 'acc-1', fromString: 'Alice', to: null, toString: null },
            { field: 'duedate', fromString: '2024-03-01 00:00:00.0', toString: null },
            { field: 'labels', fromString: 'a b', toString: '' },
            { field: 'Fix Version', fromString: null, toString: 'v1' },
          ],
        },
        {
          id: '2',
          author: null,
          created: 'pas une date',
          items: [{ field: 'status', toString: null }],
        },
      ],
      people,
      findings,
    )

    expect(rows.map((row) => [row.field, row.before, row.after])).toEqual([
      ['status', { name: 'To Do' }, { name: 'Done' }],
      ['priority', 'high', 'medium'],
      ['assignee', { id: 'user-1', name: 'Alice' }, null],
      ['dueDate', '2024-03-01', null],
      ['labels', ['a', 'b'], []],
      ['jira:Fix Version', null, 'v1'],
    ])
    expect(rows[0]).toMatchObject({ actorId: 'user-1', at: new Date('2024-01-02T02:04:05.000Z') })
    expect(findings.entries().map(([label]) => label)).toEqual([
      'history entries with an unreadable date, skipped',
      'history kept as jira: rows, field Fix Version',
    ])
  })
})

describe('mapHistory : champs écartés', () => {
  it('écarte le rang et les champs internes, par identifiant ou par nom, en les comptant', () => {
    const findings = new Findings()
    const rows = mapHistory(
      [
        {
          id: '1',
          author: null,
          created: '2024-01-02T03:04:05.000+0000',
          items: [
            { field: 'Rank', fieldId: 'customfield_1', toString: 'x' },
            { field: 'Development', fieldId: 'customfield_2', toString: 'x' },
            { field: 'rank', toString: 'x' },
            { field: 'summary', fromString: 'a', toString: 'b' },
          ],
        },
      ],
      new People(new Map()),
      findings,
      { ids: new Set(['customfield_2']), names: new Set() },
    )

    expect(rows.map((row) => row.field)).toEqual(['title'])
    expect(Object.fromEntries(findings.entries())).toEqual({
      'history dropped (internal, rank, resolution or comment), field Development': 1,
      'history dropped (internal, rank, resolution or comment), field Rank': 1,
      'history dropped (internal, rank, resolution or comment), field rank': 1,
    })
  })
})

describe('planProject', () => {
  const issue = (
    key: string,
    typeName: string,
    parentKey: string | null,
    extra: Partial<ImportIssue> = {},
  ): ImportIssue => ({
    jiraId: key,
    key,
    number: Number(key.split('-')[1]),
    title: key,
    description: null,
    typeName,
    parentCapable: typeName === 'Epic' || typeName === 'Initiative',
    subtask: typeName === 'Sub-task',
    statusName: 'To Do',
    statusCategory: 'todo',
    priorityName: null,
    reporterId: null,
    assigneeId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    dueDate: null,
    labels: [],
    parentKey,
    custom: {},
    otherFields: [],
    rank: null,
    comments: [],
    changes: [],
    attachments: [],
    links: [],
    watcherIds: [],
    ...extra,
  })
  const input = (issues: ImportIssue[], over: Partial<PlanInput> = {}): PlanInput => ({
    project: { id: '1', key: 'ORC', name: 'Orchard' },
    issues,
    existing: null,
    targets: {
      types: [
        { id: null, name: 'Epic', isEpic: true, isSubtask: false },
        { id: null, name: 'Tâche', isEpic: false, isSubtask: false },
        { id: null, name: 'Sous-tâche', isEpic: false, isSubtask: true },
      ],
      statuses: [{ id: null, name: 'À faire', category: 'todo' }],
    },
    classes: new Map(),
    leadId: null,
    attachmentMaxBytes: 100,
    selectedKeys: new Set(['ORC']),
    findings: new Findings(),
    ...over,
  })

  it('garde un parent epic, laisse tomber un parent qui n est pas un epic et un niveau de trop', () => {
    const issues = [
      issue('ORC-1', 'Initiative', null),
      issue('ORC-2', 'Epic', 'ORC-1'),
      issue('ORC-3', 'Task', 'ORC-2'),
      issue('ORC-4', 'Task', 'ORC-3'),
      issue('ORC-5', 'Task', 'ORC-9'),
    ]
    const findings = new Findings()
    const plan = planProject(input(issues, { findings }))

    expect(issues.map((entry) => entry.parentKey)).toEqual([null, null, 'ORC-2', null, null])
    expect(plan.counts.epics).toBe(1)
    expect(
      findings.map.get(
        'parent links dropped (the parent is not an epic, or the ticket has several levels)',
      ),
    ).toBe(3)
  })

  it("garde le parent d'une sous-tâche qui est un ticket ordinaire, et dit ce qu'elle laisse sur place", () => {
    const issues = [
      issue('ORC-1', 'Epic', null),
      issue('ORC-2', 'Task', 'ORC-1'),
      issue('ORC-3', 'Sub-task', 'ORC-2'),
      issue('ORC-4', 'Sub-task', 'ORC-1'),
      issue('ORC-5', 'Sub-task', 'ORC-3'),
      issue('ORC-6', 'Sub-task', 'ORC-9'),
    ]
    const findings = new Findings()
    const plan = planProject(input(issues, { findings }))

    expect(issues.map((entry) => entry.parentKey)).toEqual([
      null,
      'ORC-1',
      'ORC-2',
      null,
      null,
      null,
    ])
    expect(plan.types.find((type) => type.jiraName === 'Sub-task')).toMatchObject({
      target: 'Sous-tâche',
      create: false,
      isSubtask: true,
    })
    expect(
      findings.map.get(
        'sub-task parent links dropped (the parent is not an ordinary ticket of the project)',
      ),
    ).toBe(3)
  })

  it('apparie les types et statuts par nom (accents et alias compris) et crée les autres', () => {
    const plan = planProject(
      input([
        issue('ORC-1', 'Task', null),
        issue('ORC-2', 'Initiative', null, {
          statusName: 'In Progress',
          statusCategory: 'in_progress',
        }),
        issue('ORC-3', 'epic', null, { statusName: 'A FAIRE' }),
      ]),
    )

    expect(
      plan.types.map((type) => [type.jiraName, type.target, type.create, type.isEpic]),
    ).toEqual([
      ['epic', 'Epic', false, true],
      ['Initiative', 'Initiative', true, true],
      ['Task', 'Tâche', false, false],
    ])
    expect(
      plan.statuses.map((status) => [
        status.jiraName,
        status.target,
        status.create,
        status.category,
      ]),
    ).toEqual([
      ['A FAIRE', 'À faire', false, 'todo'],
      ['In Progress', 'In Progress', true, 'in_progress'],
      ['To Do', 'À faire', false, 'todo'],
    ])
  })

  it('bloque une clé qui n est pas une clé de projet de Jalon et un projet qui vient d ailleurs', () => {
    expect(
      planProject(input([], { project: { id: '1', key: 'MY_KEY', name: 'x' } })).blockers[0],
    ).toContain('not a valid Jalon project key')
    const foreign = {
      id: 'p',
      fromThisSource: false,
      types: [],
      statuses: [],
      numbers: new Map(),
      imported: {
        issue: new Map(),
        comment: new Set<string>(),
        attachment: new Set<string>(),
        link: new Set<string>(),
      },
      activeFields: 0,
    }

    expect(planProject(input([], { existing: foreign })).blockers[0]).toContain(
      'was not imported from this site',
    )
  })

  it('refuse les champs au-delà de la limite et les choix trop nombreux, en disant pourquoi', () => {
    const classes = new Map([
      ['f1', { jiraId: 'f1', name: 'Choix', kind: 'select' as const }],
      ['f2', { jiraId: 'f2', name: 'Autre', kind: 'text' as const }],
    ])
    const options = Array.from({ length: 101 }, (_, index) => `option ${index}`)
    const issues = options.map((label, index) =>
      issue(`ORC-${index + 1}`, 'Task', null, {
        custom: { f1: label, ...(index === 0 ? { f2: 'x' } : {}) },
      }),
    )

    const many = planProject(input(issues, { classes }))
    const full = planProject(
      input(issues.slice(0, 1), {
        classes,
        existing: {
          id: 'p',
          fromThisSource: true,
          types: [],
          statuses: [],
          numbers: new Map(),
          imported: {
            issue: new Map(),
            comment: new Set(),
            attachment: new Set(),
            link: new Set(),
          },
          activeFields: 50,
        },
      }),
    )

    expect(many.fields.find((field) => field.jiraId === 'f1')).toMatchObject({
      kind: null,
      reason: 'more than 100 distinct choices',
    })
    expect(many.fields.find((field) => field.jiraId === 'f2')).toMatchObject({ kind: 'text' })
    expect(
      full.fields.every(
        (field) => field.kind === null && field.reason?.includes('50 custom fields'),
      ),
    ).toBe(true)
  })

  it('écarte une pièce jointe trop grosse et ne reprend pas ce qui est déjà importé', () => {
    const file = (id: string, size: number) => ({
      jiraId: id,
      fileName: id,
      size,
      createdAt: new Date(0),
      uploaderId: null,
      contentUrl: '/x',
    })
    const entry = issue('ORC-1', 'Task', null, {
      attachments: [file('a', 50), file('b', 500), file('c', 10)],
    })
    const findings = new Findings()
    const plan = planProject(
      input([entry], {
        findings,
        existing: {
          id: 'p',
          fromThisSource: true,
          types: [],
          statuses: [],
          numbers: new Map(),
          imported: {
            issue: new Map(),
            comment: new Set(),
            attachment: new Set(['c']),
            link: new Set(),
          },
          activeFields: 0,
        },
      }),
    )

    expect(entry.attachments.map((item) => item.jiraId)).toEqual(['a'])
    expect(plan.counts).toMatchObject({
      attachments: 1,
      attachmentBytes: 50,
      attachmentsSkipped: 1,
    })
    expect(findings.map.get('attachments over the size limit, skipped')).toBe(1)
  })
})

describe('appariement des statuts', () => {
  const issue = (statusName: string): ImportIssue => ({
    jiraId: statusName,
    key: 'ORC-1',
    number: 1,
    title: 't',
    description: null,
    typeName: 'Task',
    parentCapable: false,
    subtask: false,
    statusName,
    statusCategory: 'done',
    priorityName: null,
    reporterId: null,
    assigneeId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    dueDate: null,
    labels: [],
    parentKey: null,
    custom: {},
    otherFields: [],
    rank: null,
    comments: [],
    changes: [],
    attachments: [],
    links: [],
    watcherIds: [],
  })
  const targets = [
    { id: null, name: 'À faire', category: 'todo' as const },
    { id: null, name: 'Terminé', category: 'done' as const },
  ]

  it('suit l ordre : nom exact, nom normalisé, alias, puis création', () => {
    const names = [
      'termine',
      'Terminé(e)',
      'Terminé(es)',
      'Terminées',
      'Fini',
      'Fait',
      'A faire',
      'Backlog',
      'Done',
    ]
    const matched = planStatuses(names.map(issue), targets).map((status) => [
      status.jiraName,
      status.target,
      status.rule,
    ])

    expect(matched).toEqual([
      ['A faire', 'À faire', 'exact name'],
      ['Backlog', 'Backlog', null],
      ['Done', 'Terminé', 'alias'],
      ['Fait', 'Terminé', 'alias'],
      ['Fini', 'Terminé', 'alias'],
      ['termine', 'Terminé', 'exact name'],
      ['Terminé(e)', 'Terminé', 'normalised name'],
      ['Terminé(es)', 'Terminé', 'normalised name'],
      ['Terminées', 'Terminées', null],
    ])
  })
})
