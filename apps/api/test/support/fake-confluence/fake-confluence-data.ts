/*
 * Les données inventées du faux site Confluence : des espaces de chaque genre (global, base de connaissances, archivé,
 * personnel, sans correspondance), des arbres de pages, des restrictions, des versions et des pièces jointes. Rien de
 * réel : personnes, titres et textes sont fictifs, les adresses `example.com`.
 */

export type FakePage = {
  id: string
  spaceId: string
  title: string
  parentId: string | null
  parentType: 'page' | 'folder'
  position: number | null
  authorId: string
  createdAt: string
  versionNumber: number
  versionAuthorId: string
  versionCreatedAt: string
  body: string
  labels: string[]
  /** `open`, ou les comptes (et groupes) listés quand la page est restreinte. */
  restriction: { users: string[]; groups: string[] } | null
  /** Corps des versions antérieures, par numéro. */
  earlier: Record<number, { body: string; authorId: string; createdAt: string }>
}

/** Un dossier de l'arbre : l'API v2 ne les liste pas, on les lit un par un par leur identifiant. */
export type FakeFolder = {
  id: string
  spaceId: string
  title: string
  parentId: string | null
  parentType: 'page' | 'folder'
  position: number | null
  authorId: string
  createdAt: string
  /** Les comptes listés quand le dossier est restreint. */
  restriction: { users: string[]; groups: string[] } | null
}

export type FakeAttachment = {
  id: string
  pageId: string
  title: string
  mediaType: string
  size: number | null
  createdAt: string
  authorId: string
}

export type FakeSpace = { id: string; key: string; name: string; type: string; status: string }

export type FakeSite = {
  spaces: FakeSpace[]
  pages: FakePage[]
  folders: FakeFolder[]
  attachments: FakeAttachment[]
  files: Record<string, Buffer>
  users: Record<string, { displayName: string }>
  /** Page dont la première lecture répond 429. */
  throttledPage: string
  /** Pièces jointes dont le téléchargement répond 500 en continu. */
  failingFiles: string[]
}

export const ALICE = 'acc-alice'
export const BOB = 'acc-bob'
export const CAROL = 'acc-carol'
export const DAN = 'acc-dan'

/** Adresses des personnes reliées dans les tests. */
export const ADDRESSES = {
  alice: 'alice@confluence-import.example.com',
  bob: 'bob@confluence-import.example.com',
}

export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('fake-pixels'),
])

export const folder = (
  id: string,
  spaceId: string,
  title: string,
  parentId: string | null,
  position: number | null,
  extra: Partial<FakeFolder> = {},
): FakeFolder => ({
  id,
  spaceId,
  title,
  parentId,
  parentType: 'page',
  position,
  authorId: ALICE,
  createdAt: '2024-01-05T07:00:00.000Z',
  restriction: null,
  ...extra,
})

const SPACES: FakeSpace[] = [
  { id: '1001', key: 'DOCS', name: 'Espace inventé A', type: 'global', status: 'current' },
  { id: '1002', key: 'ORCH', name: 'Espace inventé B', type: 'knowledge_base', status: 'current' },
  { id: '1003', key: 'OLDS', name: 'Espace inventé C', type: 'global', status: 'archived' },
  {
    id: '1004',
    key: '~acc-erin',
    name: 'Espace personnel inventé',
    type: 'personal',
    status: 'current',
  },
  { id: '1005', key: 'NOMAP', name: 'Espace inventé D', type: 'global', status: 'current' },
  { id: '1006', key: 'SKIP', name: 'Espace inventé E', type: 'global', status: 'current' },
]

export const page = (
  id: string,
  spaceId: string,
  title: string,
  parentId: string | null,
  position: number | null,
  body: string,
  extra: Partial<FakePage> = {},
): FakePage => ({
  id,
  spaceId,
  title,
  parentId,
  parentType: 'page',
  position,
  authorId: ALICE,
  createdAt: '2024-01-05T07:00:00.000Z',
  versionNumber: 1,
  versionAuthorId: ALICE,
  versionCreatedAt: '2024-01-05T07:00:00.000Z',
  body,
  labels: [],
  restriction: null,
  earlier: {},
  ...extra,
})

const guideBody = (origin: string): string =>
  `<h1>Guide</h1><p>Voir <ac:link><ri:page ri:content-title="Accueil"/></ac:link> et ` +
  `<a href="${origin}/wiki/spaces/DOCS/pages/11/Archives">les archives</a> et ` +
  `<ac:link><ri:page ri:space-key="ORCH" ri:content-title="Runbook"/></ac:link>, ` +
  `<a href="${origin}/wiki/spaces/ZZZ/pages/999/Inconnue">hors import</a>.</p>` +
  '<ac:image ac:width="120"><ri:attachment ri:filename="schema.png"/></ac:image>' +
  '<ac:image><ri:url ri:value="https://example.com/logo.png"/></ac:image>' +
  '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">js</ac:parameter>' +
  '<ac:plain-text-body><![CDATA[if (a < b) { run() }]]></ac:plain-text-body></ac:structured-macro>' +
  '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Information utile</p></ac:rich-text-body></ac:structured-macro>' +
  '<ac:structured-macro ac:name="chart"><ac:rich-text-body><p>texte du graphique</p></ac:rich-text-body></ac:structured-macro>' +
  '<table><tbody><tr><th>Nom</th><th>Valeur</th></tr><tr><td>un</td><td>1</td></tr></tbody></table>' +
  '<ac:task-list><ac:task><ac:task-status>complete</ac:task-status><ac:task-body>fait</ac:task-body></ac:task></ac:task-list>' +
  `<p><ac:link><ri:user ri:account-id="${ALICE}"/></ac:link> <ac:link><ri:user ri:account-id="${CAROL}"/></ac:link> ` +
  '<ac:emoticon ac:name="smile"/>' +
  '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">ORC-1</ac:parameter></ac:structured-macro> ' +
  '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">QQQ-9</ac:parameter></ac:structured-macro></p>'

/** Le site inventé ; `origin` sert aux adresses internes des corps de pages. */
export const buildSite = (origin: string): FakeSite => ({
  spaces: SPACES.map((space) => ({ ...space })),
  folders: [],
  pages: [
    page(
      '10',
      '1001',
      'Accueil',
      null,
      0,
      "<p>Bienvenue sur l'accueil.</p><ul><li>un</li><li>deux</li></ul>",
      {
        versionNumber: 3,
        versionAuthorId: BOB,
        versionCreatedAt: '2024-03-01T10:00:00.000Z',
        labels: ['alpha', 'beta'],
        earlier: {
          1: {
            body: '<p>Première rédaction.</p>',
            authorId: ALICE,
            createdAt: '2024-01-05T07:00:00.000Z',
          },
          2: {
            body: '<p>Deuxième rédaction.</p>',
            authorId: BOB,
            createdAt: '2024-02-01T08:00:00.000Z',
          },
        },
      },
    ),
    page('11', '1001', 'Archives', '10', 0, '<p>Pages anciennes.</p>', { authorId: BOB }),
    page('12', '1001', 'Guide', '10', 1, guideBody(origin), {
      versionNumber: 2,
      versionCreatedAt: '2024-02-10T09:30:00.000Z',
    }),
    page('13', '1001', 'Secret', '10', 2, '<p>Contenu restreint.</p>', {
      restriction: { users: [ALICE, CAROL], groups: [] },
    }),
    page('14', '1001', 'Sous le secret', '13', 0, '<p>Sous une page restreinte.</p>'),
    page('15', '1001', 'Orpheline', 'dossier-1', 3, '<p>Sous un dossier.</p>', {
      parentType: 'folder',
    }),
    page('16', '1001', 'Modifiée à la main', null, 1, '<p>Texte de départ.</p>'),
    page('17', '1001', 'Réservée', null, 2, '<p>Seulement pour Alice.</p>', {
      restriction: { users: [ALICE], groups: [] },
    }),
    page('20', '1002', 'Runbook', null, 0, '<p>Procédure en <strong>deux</strong> temps.</p>', {
      versionNumber: 2,
      versionCreatedAt: '2024-04-01T12:00:00.000Z',
      earlier: {
        1: {
          body: '<p>Procédure en un temps.</p>',
          authorId: ALICE,
          createdAt: '2024-01-05T07:00:00.000Z',
        },
      },
    }),
    page(
      '21',
      '1002',
      'Procédure',
      '20',
      0,
      '<p>Ticket <ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">ORC-2</ac:parameter></ac:structured-macro>.</p>',
    ),
    page('30', '1003', 'Archivée', null, 0, '<p>Dans un espace archivé.</p>'),
    page('40', '1004', 'Note perso', null, 0, '<p>Dans un espace personnel.</p>'),
    page('50', '1005', 'Sans correspondance', null, 0, '<p>Rien ne doit l importer.</p>'),
    page('60', '1006', 'Écartée', null, 0, '<p>Écartée par le fichier.</p>'),
  ],
  attachments: [
    {
      id: 'att-1',
      pageId: '12',
      title: 'schema.png',
      mediaType: 'image/png',
      size: PNG.length,
      createdAt: '2024-02-01T08:00:00.000Z',
      authorId: ALICE,
    },
    {
      id: 'att-2',
      pageId: '12',
      title: 'notes.txt',
      mediaType: 'text/plain',
      size: 12,
      createdAt: '2024-02-02T08:00:00.000Z',
      authorId: CAROL,
    },
    {
      id: 'att-3',
      pageId: '12',
      title: 'gros.bin',
      mediaType: 'application/octet-stream',
      size: 3000,
      createdAt: '2024-02-03T08:00:00.000Z',
      authorId: ALICE,
    },
    {
      id: 'att-4',
      pageId: '12',
      title: 'disparu.bin',
      mediaType: 'application/octet-stream',
      size: 5,
      createdAt: '2024-02-04T08:00:00.000Z',
      authorId: ALICE,
    },
    {
      id: 'att-5',
      pageId: '20',
      title: 'courbe.svg',
      mediaType: 'image/svg+xml',
      size: 20,
      createdAt: '2024-02-05T08:00:00.000Z',
      authorId: BOB,
    },
  ],
  files: {
    'att-1': PNG,
    'att-2': Buffer.from('texte brut 1'),
    'att-3': Buffer.alloc(3000, 1),
    'att-5': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
  },
  users: {
    [ALICE]: { displayName: 'Alice Martin' },
    [BOB]: { displayName: 'Bob Stone' },
    [CAROL]: { displayName: 'Carol Unmapped' },
    [DAN]: { displayName: 'Dan Left Empty' },
  },
  throttledPage: '16',
  failingFiles: [],
})
