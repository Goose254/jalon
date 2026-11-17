/** Les données inventées du faux site Jira : deux projets, des personnes `example.com`, des tickets de chaque genre. */

// -- Imports internes --
import { everyNodeDescription, mentionDoc, simpleDoc } from './adf-fixture.js'

export type FakeIssue = { id: string; key: string; fields: Record<string, unknown> }

export type FakeSite = {
  projects: { id: string; key: string; name: string; description: string; lead: object | null }[]
  fields: object[]
  issues: FakeIssue[]
  comments: Record<string, object[]>
  changelog: Record<string, object[]>
  watchers: Record<string, object[]>
  files: Record<string, Buffer>
  /** Le ticket dont la première lecture des commentaires répond 429. */
  throttledIssue: string
  /** Pièces jointes dont le téléchargement répond 500 en continu. */
  failingFiles: string[]
}

const user = (
  accountId: string,
  displayName: string,
): { accountId: string; displayName: string } => ({ accountId, displayName })

export const ALICE = user('acc-alice', 'Alice Martin')
export const BOB = user('acc-bob', 'Bob Stone')
export const CAROL = user('acc-carol', 'Carol Unmapped')
export const BOT = { accountId: 'acc-bot', displayName: 'Automation Bot', accountType: 'app' }
export const DAN = user('acc-dan', 'Dan Left Empty')

/** Adresses des personnes reliées dans les tests. */
export const ADDRESSES = {
  alice: 'alice@jira-import.example.com',
  bob: 'bob@jira-import.example.com',
  dan: 'dan@jira-import.example.com',
}

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('fake-pixels'),
])

const CUSTOM = 'com.atlassian.jira.plugin.system.customfieldtypes'

const field = (id: string, name: string, schema: object | null, custom = true): object => ({
  id,
  name,
  custom,
  ...(schema === null ? {} : { schema }),
})

const history = (id: string, author: object | null, created: string, items: object[]): object => ({
  id,
  author,
  created,
  items,
})

const issue = (
  id: string,
  key: string,
  type: { name: string; level?: number },
  status: [string, string],
  extra: Record<string, unknown> = {},
): FakeIssue => ({
  id,
  key,
  fields: {
    summary: `Ticket inventé ${key}`,
    description: null,
    status: { name: status[0], statusCategory: { key: status[1] } },
    issuetype: { name: type.name, hierarchyLevel: type.level ?? 0 },
    priority: { name: 'Medium' },
    reporter: ALICE,
    assignee: null,
    created: '2024-01-10T09:00:00.000+0000',
    updated: '2024-02-01T10:30:00.000+0000',
    duedate: null,
    labels: [],
    issuelinks: [],
    attachment: [],
    ...extra,
  },
})

export const buildSite = (origin: string): FakeSite => {
  const orc1 = issue(
    '10001',
    'ORC-1',
    { name: 'Epic', level: 1 },
    ['In Progress', 'indeterminate'],
    {
      summary: 'Lancement du verger',
      description: everyNodeDescription(origin),
      priority: { name: 'High' },
      labels: ['fruit', 'Fruit'],
      customfield_10019: '0|i0003:',
      created: '2024-01-05T08:00:00.000+0100',
    },
  )
  const orc2 = issue('10002', 'ORC-2', { name: 'Task' }, ['To Do', 'new'], {
    summary: 'Préparer les pommes',
    description: simpleDoc('Trier les pommes avant la livraison'),
    priority: { name: 'Blocker' },
    reporter: CAROL,
    assignee: BOB,
    duedate: '2024-03-15',
    labels: ['pommes', 'urgent'],
    parent: { key: 'ORC-1', id: '10001' },
    customfield_10016: 5,
    customfield_10020: { value: 'Major', id: '1' },
    customfield_10021: [{ value: 'alpha' }, { value: 'beta' }],
    customfield_10022: '2024-05-01',
    customfield_10023: simpleDoc('Notes en plusieurs mots'),
    customfield_10024: 'Equipe verger',
    customfield_10025: { accountId: 'acc-alice', displayName: 'Alice Martin' },
    customfield_10019: '0|i0001:',
    customfield_10030: { summary: 'branches' },
    customfield_10031: 'purple',
    issuelinks: [
      { id: '7001', type: { name: 'Blocks' }, outwardIssue: { key: 'ORC-3' } },
      { id: '7002', type: { name: 'Cloners' }, inwardIssue: { key: 'ORC-7' } },
    ],
    attachment: [
      {
        id: '9001',
        filename: 'diagram.png',
        size: PNG.length,
        created: '2024-01-12T09:00:00.000+0000',
        author: ALICE,
        content: `${origin}/rest/api/3/attachment/content/9001`,
      },
      {
        id: '9002',
        filename: 'big.bin',
        size: 3000,
        created: '2024-01-12T09:05:00.000+0000',
        author: ALICE,
        content: `${origin}/rest/api/3/attachment/content/9002`,
      },
      {
        id: '9003',
        filename: 'liar.bin',
        size: 10,
        created: '2024-01-12T09:06:00.000+0000',
        author: BOB,
        content: `${origin}/rest/api/3/attachment/content/9003`,
      },
    ],
  })
  const orc3 = issue('10003', 'ORC-3', { name: 'Bug' }, ['Done', 'done'], {
    summary: 'Pommes tombées',
    priority: { name: 'Lowest' },
    assignee: ALICE,
    customfield_10019: '0|i0002:',
    customfield_10016: 3,
    issuelinks: [
      { id: '7001', type: { name: 'Blocks' }, inwardIssue: { key: 'ORC-2' } },
      { id: '7003', type: { name: 'Duplicate' }, outwardIssue: { key: 'ORC-7' } },
    ],
  })
  const orc5 = issue(
    '10005',
    'ORC-5',
    { name: 'Sub-task', level: -1 },
    ['Blocked', 'indeterminate'],
    {
      summary: 'Sous-tâche',
      parent: { key: 'ORC-2', id: '10002' },
      priority: null,
      reporter: DAN,
    },
  )
  const orc7 = issue('10007', 'ORC-7', { name: 'Task' }, ['To Do', 'new'], {
    summary: 'Ticket avec lien externe au projet',
    customfield_10014: 'ORC-1',
    customfield_10019: '0|i0000:',
    issuelinks: [
      { id: '7002', type: { name: 'Cloners' }, outwardIssue: { key: 'ORC-2' } },
      { id: '7003', type: { name: 'Duplicate' }, inwardIssue: { key: 'ORC-3' } },
      { id: '7004', type: { name: 'Blocks' }, outwardIssue: { key: 'BEE-1' } },
      { id: '7005', type: { name: 'Relates' }, outwardIssue: { key: 'OUT-9' } },
    ],
  })
  const bee1 = issue('20001', 'BEE-1', { name: 'Task' }, ['In Progress', 'indeterminate'], {
    summary: 'Inspection de la ruche',
    issuelinks: [{ id: '7004', type: { name: 'Blocks' }, inwardIssue: { key: 'ORC-7' } }],
  })
  const bee2 = issue('20002', 'BEE-2', { name: 'Bug' }, ['Terminé(e)', 'done'], {
    summary: 'Miel renversé',
  })

  return {
    projects: [
      { id: '1', key: 'ORC', name: 'Orchard', description: 'Un verger inventé', lead: ALICE },
      { id: '2', key: 'BEE', name: 'Beehive', description: '', lead: null },
    ],
    fields: [
      field('summary', 'Summary', { type: 'string', system: 'summary' }, false),
      field('customfield_10016', 'Story point estimate', {
        type: 'number',
        custom: `${CUSTOM}:float`,
      }),
      field('customfield_10020', 'Severity', { type: 'option', custom: `${CUSTOM}:select` }),
      field('customfield_10021', 'Components tags', {
        type: 'array',
        items: 'option',
        custom: `${CUSTOM}:multiselect`,
      }),
      field('customfield_10022', 'Release date', { type: 'date', custom: `${CUSTOM}:datepicker` }),
      field('customfield_10023', 'Notes', { type: 'string', custom: `${CUSTOM}:textarea` }),
      field('customfield_10024', 'Owner team', { type: 'string', custom: `${CUSTOM}:textfield` }),
      field('customfield_10025', 'Reviewer', { type: 'user', custom: `${CUSTOM}:userpicker` }),
      field('customfield_10019', 'Classement', {
        type: 'any',
        custom: 'com.pyxis.greenhopper.jira:gh-lexo-rank',
      }),
      field('customfield_10030', 'Development', {
        type: 'any',
        custom: 'com.atlassian.jira.plugins.jira-development-integration-plugin:devsummarycf',
      }),
      field('customfield_10031', 'Issue color', {
        type: 'string',
        custom: 'com.atlassian.jira.plugin.system.customfieldtypes:jsw-issue-color',
      }),
      field('customfield_10040', 'Epic Color', {
        type: 'string',
        custom: 'com.pyxis.greenhopper.jira:gh-epic-color',
      }),
      field('customfield_10014', 'Epic Link', {
        type: 'any',
        custom: 'com.pyxis.greenhopper.jira:gh-epic-link',
      }),
      field('customfield_10099', 'Never used', { type: 'string', custom: `${CUSTOM}:textfield` }),
    ],
    issues: [orc1, orc2, orc3, orc5, orc7, bee1, bee2],
    comments: {
      'ORC-2': [
        {
          id: '8001',
          author: ALICE,
          body: mentionDoc('acc-bob', 'Bob Stone', 'peux-tu regarder les pommes ?'),
          created: '2024-01-11T10:00:00.000+0000',
          updated: '2024-01-11T10:00:00.000+0000',
        },
        {
          id: '8002',
          author: CAROL,
          body: simpleDoc('Les poires attendront'),
          created: '2024-01-12T11:00:00.000+0000',
          updated: '2024-01-13T12:00:00.000+0000',
        },
        {
          id: '8003',
          author: DAN,
          body: simpleDoc('Commentaire de quelqu un laissé vide'),
          created: '2024-01-14T11:00:00.000+0000',
          updated: '2024-01-14T11:00:00.000+0000',
          visibility: { type: 'role', value: 'Developers' },
        },
        {
          id: '8004',
          author: ALICE,
          body: null,
          created: '2024-01-15T11:00:00.000+0000',
          updated: '2024-01-15T11:00:00.000+0000',
        },
      ],
      'ORC-3': [
        {
          id: '8005',
          author: ALICE,
          body: simpleDoc('zeppelin retrouvé dans le verger'),
          created: '2024-01-20T10:00:00.000+0000',
          updated: '2024-01-20T10:00:00.000+0000',
        },
      ],
    },
    changelog: {
      'ORC-3': [
        history('6101', BOT, '2024-01-21T09:00:00.000+0000', [
          {
            field: 'Rank',
            fieldId: 'customfield_10019',
            fromString: null,
            toString: 'Ranked higher',
          },
          { field: 'Development', fieldId: 'customfield_10030', fromString: null, toString: 'x' },
          { field: 'Fix Version', fromString: null, toString: 'v2' },
        ]),
      ],
      'ORC-2': [
        history('6001', ALICE, '2024-01-11T09:00:00.000+0000', [
          { field: 'status', fromString: 'To Do', toString: 'In Progress' },
          { field: 'assignee', from: null, fromString: null, to: 'acc-bob', toString: 'Bob Stone' },
        ]),
        history('6002', CAROL, '2024-01-12T09:00:00.000+0000', [
          { field: 'priority', fromString: 'Medium', toString: 'Blocker' },
          { field: 'summary', fromString: 'Pommes', toString: 'Préparer les pommes' },
          { field: 'labels', fromString: 'pommes', toString: 'pommes urgent' },
        ]),
        history('6003', DAN, '2024-01-13T09:00:00.000+0000', [
          { field: 'duedate', fromString: null, toString: '2024-03-15 00:00:00.0' },
          { field: 'resolution', fieldId: 'resolution', fromString: null, toString: 'Done' },
          { field: 'status', fromString: 'In Progress', toString: 'To Do' },
          { field: 'issuetype', fromString: 'Bug', toString: 'Task' },
          { field: 'Parent', from: null, fromString: null, to: '10001', toString: 'ORC-1' },
        ]),
        history('6004', ALICE, '2024-01-16T09:00:00.000+0000', [
          { field: 'description', fromString: 'Ancien texte\n\nsuite', toString: 'Nouveau texte' },
          {
            field: 'IssueParentAssociation',
            from: '10001',
            fromString: 'ORC-1',
            to: '99999',
            toString: 'OUT-5',
          },
          {
            field: 'Attachment',
            from: null,
            fromString: null,
            to: '9001',
            toString: 'diagram.png',
          },
          { field: 'Attachment', from: '9050', fromString: 'gone.txt', to: null, toString: null },
          {
            field: 'Link',
            from: null,
            fromString: null,
            to: 'ORC-3',
            toString: 'This issue blocks ORC-3',
          },
          { field: 'Comment', fromString: null, toString: 'edit' },
          { field: 'Team', fromString: null, toString: 'Equipe' },
          { field: 'Checklist', fromString: null, toString: 'a' },
          { field: 'Epic Color', fromString: null, toString: 'blue' },
          { field: 'Classement', fromString: null, toString: 'x' },
        ]),
      ],
    },
    watchers: { 'ORC-2': [ALICE, CAROL, BOB] },
    files: { '9001': PNG, '9002': Buffer.alloc(3000, 1), '9003': Buffer.alloc(3000, 2) },
    throttledIssue: 'ORC-2',
    failingFiles: [],
  }
}
