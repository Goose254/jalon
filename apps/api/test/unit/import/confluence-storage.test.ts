import { parsePageDocument, toPlainText } from '@jalon/editor'
import type { PageBlockNode, PageDocument } from '@jalon/editor'
import { describe, expect, it } from 'vitest'

import {
  fitDocument,
  labelsBlock,
  parseStorage,
  settleIssueRefs,
  toBlocks,
} from '../../../src/import/confluence/storage/storage-to-document.js'
import type { BaseContext, Tally } from '../../../src/import/confluence/storage/storage-types.js'
import { Findings } from '../../../src/import/jira/findings.js'

const SITE = 'https://example.atlassian.net'
const PAGE_ID = '00000000-0000-7000-8000-0000000000a1'
const IMAGE_ID = '00000000-0000-7000-8000-0000000000b1'
const USER_ID = '00000000-0000-7000-8000-0000000000c1'

type Run = { blocks: PageBlockNode[]; document: PageDocument; tally: Tally; notes: Findings }

const run = (source: string, overrides: Partial<BaseContext> = {}): Run => {
  const tally: Tally = {}
  const notes = new Findings()
  const base: BaseContext = {
    siteOrigin: SITE,
    spaceKey: 'DOCS',
    userOf: (accountId) => (accountId === 'acc-alice' ? USER_ID : null),
    nameOf: (accountId) =>
      accountId === 'acc-alice' ? 'Alice Martin' : accountId === 'acc-bob' ? 'Bob Durand' : '',
    pageById: (id) => (id === '123' ? PAGE_ID : null),
    pageByTitle: (space, title) => (space === 'DOCS' && title === 'Cible' ? PAGE_ID : null),
    imageNamed: (name) => (name === 'schema.png' ? IMAGE_ID : null),
    tally,
    notes,
    ...overrides,
  }
  const { blocks } = toBlocks(parseStorage(source), base)
  const fitted = fitDocument(blocks)
  expect(fitted.flag).toBeNull()

  return { blocks, document: fitted.document, tally, notes }
}

const types = (blocks: readonly { type: string }[]): string[] => blocks.map((block) => block.type)

describe('conversion du format de stockage Confluence', () => {
  it('garde paragraphes, titres (niveaux plafonnés à 3), marques, liens externes et entités', () => {
    const { document } = run(
      '<h1>Titre</h1><h5>Petit</h5><p>Un <strong>gras</strong>, <em>italique</em>, <code>code</code>, ' +
        '<span style="text-decoration: line-through;">barré</span> &amp; l&rsquo;espace&nbsp;insécable ' +
        '<a href="https://example.com/x">lien</a> <a href="javascript:alert(1)">piégé</a>.</p>',
    )

    expect(document.content[0]).toMatchObject({ type: 'heading', attrs: { level: 1 } })
    expect(document.content[1]).toMatchObject({ type: 'heading', attrs: { level: 3 } })
    const marks = JSON.stringify(document.content[2])
    expect(marks).toContain('"bold"')
    expect(marks).toContain('"strike"')
    expect(marks).toContain('https://example.com/x')
    expect(marks).not.toContain('javascript')
    expect(toPlainText(document)).toContain('piégé')
    expect(toPlainText(document)).toContain('l\u2019espace insécable')
    expect(parsePageDocument(document).ok).toBe(true)
  })

  it('convertit listes, listes imbriquées, tâches et citations', () => {
    const { document } = run(
      '<ul><li>un<ul><li>sous</li></ul></li><li><p>deux</p></li></ul>' +
        '<ol start="3"><li>trois</li></ol>' +
        '<ac:task-list><ac:task><ac:task-status>complete</ac:task-status><ac:task-body>fait</ac:task-body></ac:task>' +
        '<ac:task><ac:task-status>incomplete</ac:task-status><ac:task-body>à faire</ac:task-body></ac:task></ac:task-list>' +
        '<blockquote><p>cité</p></blockquote>',
    )

    expect(types(document.content)).toEqual(['bulletList', 'orderedList', 'taskList', 'blockquote'])
    expect(JSON.stringify(document.content[0])).toContain('"sous"')
    expect(document.content[1]).toMatchObject({ attrs: { start: 3 } })
    expect(document.content[2]).toMatchObject({
      content: [{ attrs: { checked: true } }, { attrs: { checked: false } }],
    })
  })

  it('convertit la macro code (langage valide ou non), le préformaté et noformat', () => {
    const { document } = run(
      '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">js</ac:parameter>' +
        '<ac:plain-text-body><![CDATA[if (a < b) {\n  go()\n}]]></ac:plain-text-body></ac:structured-macro>' +
        '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">pas valide!</ac:parameter>' +
        '<ac:plain-text-body><![CDATA[x]]></ac:plain-text-body></ac:structured-macro>' +
        '<pre>brut</pre>',
    )

    expect(document.content[0]).toEqual({
      type: 'codeBlock',
      attrs: { language: 'js' },
      content: [{ type: 'text', text: 'if (a < b) {\n  go()\n}' }],
    })
    expect(document.content[1]).toEqual({
      type: 'codeBlock',
      content: [{ type: 'text', text: 'x' }],
    })
    expect(document.content[2]).toMatchObject({ type: 'codeBlock' })
  })

  it('range info, note, warning, tip et panel dans des encadrés, avec le titre en gras', () => {
    const { document } = run(
      ['info', 'note', 'warning', 'tip', 'panel']
        .map(
          (name) =>
            `<ac:structured-macro ac:name="${name}"><ac:parameter ac:name="title">T</ac:parameter>` +
            `<ac:rich-text-body><p>corps ${name}</p></ac:rich-text-body></ac:structured-macro>`,
        )
        .join(''),
    )

    expect(
      document.content.map((block) => (block as { attrs?: { kind?: string } }).attrs?.kind),
    ).toEqual(['info', 'note', 'warning', 'success', 'note'])
    expect(JSON.stringify(document.content[0])).toContain('"bold"')
  })

  it('garde le corps des macros inconnues en texte et les compte par nom', () => {
    const { document, tally } = run(
      '<ac:structured-macro ac:name="widget"><ac:rich-text-body><p>ligne a</p><p>ligne b</p></ac:rich-text-body></ac:structured-macro>' +
        '<ac:structured-macro ac:name="widget"><ac:plain-text-body><![CDATA[brut]]></ac:plain-text-body></ac:structured-macro>' +
        '<ac:structured-macro ac:name="toc"/>',
    )

    expect(tally).toEqual({ widget: 2, toc: 1 })
    expect(toPlainText(document)).toBe('ligne a\nligne b\nbrut')
  })

  it('range les tableaux, avec en-têtes et fusions, et aplatit ceux qui dépassent les bornes', () => {
    const small = run(
      '<table><tbody><tr><th>A</th><th colspan="2">B</th></tr><tr><td rowspan="2">1</td><td>2</td><td>3</td></tr></tbody></table>',
    )
    expect(small.document.content[0]).toMatchObject({
      type: 'table',
      content: [
        { content: [{ type: 'tableHeader' }, { type: 'tableHeader', attrs: { colspan: 2 } }] },
        { content: [{ type: 'tableCell', attrs: { rowspan: 2 } }, {}, {}] },
      ],
    })
    const wide = run(
      `<table><tr>${'<td>c</td>'.repeat(31)}</tr><tr><td colspan="99">x</td></tr></table>`,
    )
    expect(types(wide.document.content)).toEqual(['paragraph', 'paragraph'])
    expect(wide.notes.map.get('tables beyond the supported size, flattened to text')).toBe(1)
  })

  it('met pageRef pour les liens vers une page importée, texte pour les autres', () => {
    const { document, notes } = run(
      '<p><ac:link><ri:page ri:content-title="Cible"/></ac:link> ' +
        '<ac:link><ri:page ri:content-title="Absente"/><ac:plain-text-link-body><![CDATA[ailleurs]]></ac:plain-text-link-body></ac:link> ' +
        `<a href="${SITE}/wiki/spaces/DOCS/pages/123/Cible">a</a> ` +
        `<a href="${SITE}/wiki/spaces/DOCS/pages/999/Autre">b</a></p>`,
    )

    const json = JSON.stringify(document)
    expect(json.split(`"pageId":"${PAGE_ID}"`)).toHaveLength(3)
    expect(toPlainText(document)).toContain('ailleurs')
    expect(notes.map.get('links to pages that are not imported, kept as text')).toBe(2)
  })

  it('met une image de la page en nœud image, une adresse externe en lien et une pièce jointe absente en texte', () => {
    const { document, notes } = run(
      '<p>avant <ac:image ac:width="200" ac:alt="Schéma"><ri:attachment ri:filename="schema.png"/></ac:image> après</p>' +
        '<ac:image><ri:url ri:value="https://example.com/logo.png"/></ac:image>' +
        '<ac:image><ri:attachment ri:filename="perdue.png"/></ac:image>',
    )

    expect(types(document.content).slice(0, 3)).toEqual(['paragraph', 'image', 'paragraph'])
    expect(document.content[1]).toEqual({
      type: 'image',
      attrs: { attachmentId: IMAGE_ID, alt: 'Schéma', width: 200 },
    })
    expect(JSON.stringify(document)).toContain('https://example.com/logo.png')
    expect(types(document.content)).not.toContain('table')
    expect(JSON.stringify(document).split('"image"')).toHaveLength(2)
    expect(notes.map.get('external images, kept as links')).toBe(1)
    expect(notes.map.get('images whose attachment is not imported, kept as their name')).toBe(1)
  })

  it('met une mention reliée en mention, une non reliée en nom d affichage', () => {
    const { document } = run(
      '<p><ac:link><ri:user ri:account-id="acc-alice"/></ac:link> et <ac:link><ri:user ri:account-id="acc-bob"/></ac:link></p>',
    )

    expect(document.content[0]).toMatchObject({
      content: [
        { type: 'mention', attrs: { userId: USER_ID, label: 'Alice Martin' } },
        { type: 'text', text: ' et Bob Durand' },
      ],
    })
  })

  it('règle les références de ticket : macro Jira et lien du site, texte quand la clé est inconnue', () => {
    const body = toBlocks(
      parseStorage(
        '<p><ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">ABC-12</ac:parameter></ac:structured-macro> ' +
          `<a href="${SITE}/browse/ABC-13">x</a> <ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">ZZZ-1</ac:parameter></ac:structured-macro></p>`,
      ),
      {
        siteOrigin: SITE,
        spaceKey: 'DOCS',
        userOf: () => null,
        nameOf: () => '',
        pageById: () => null,
        pageByTitle: () => null,
        imageNamed: () => null,
        tally: {},
        notes: new Findings(),
      },
    )

    expect(body.issueKeys.sort()).toEqual(['ABC-12', 'ABC-13', 'ZZZ-1'])
    expect(settleIssueRefs(body.blocks, new Set(['ABC-12']))).toBe(2)
    const text = toPlainText(fitDocument(body.blocks).document)
    expect(text).toContain('ABC-12')
    expect(text).toContain('ABC-13')
    expect(JSON.stringify(body.blocks).split('issueRef')).toHaveLength(2)
  })

  it('met les émoticônes, les dates et les statuts en texte ; garde les conteneurs de mise en page', () => {
    const { document, tally } = run(
      '<ac:layout><ac:layout-section ac:type="two_equal"><ac:layout-cell><p>gauche <ac:emoticon ac:name="smile"/></p></ac:layout-cell>' +
        '<ac:layout-cell><p><time datetime="2024-05-01"/> <ac:structured-macro ac:name="status"><ac:parameter ac:name="title">EN COURS</ac:parameter></ac:structured-macro></p></ac:layout-cell></ac:layout-section></ac:layout>',
    )

    expect(toPlainText(document)).toBe('gauche :)\n2024-05-01 EN COURS')
    expect(tally).toEqual({})
  })

  it('garde le texte d un élément ac: inconnu et le compte', () => {
    const { document, tally } = run('<p>a <ac:mystery>texte gardé</ac:mystery></p>')

    expect(toPlainText(document)).toBe('a texte gardé')
    expect(tally).toEqual({ 'ac:mystery': 1 })
  })

  it('ajoute les étiquettes en dernière ligne', () => {
    const blocks = [...run('<p>corps</p>').blocks, ...labelsBlock(['alpha', 'beta'])]

    expect(toPlainText(fitDocument(blocks).document)).toBe('corps\nÉtiquettes : alpha, beta')
    expect(labelsBlock([])).toEqual([])
  })

  it('garde le texte seul d un document refusé par le validateur, et le signale', () => {
    // Quinze listes imbriquées dépassent la profondeur permise d'une page.
    let xml = 'cœur'
    for (let level = 0; level < 15; level += 1) {
      xml = `<ul><li>niveau ${level}${xml}</li></ul>`
    }
    const tally: Tally = {}
    const { blocks } = toBlocks(parseStorage(xml), {
      siteOrigin: SITE,
      spaceKey: 'DOCS',
      userOf: () => null,
      nameOf: () => '',
      pageById: () => null,
      pageByTitle: () => null,
      imageNamed: () => null,
      tally,
      notes: new Findings(),
    })
    const fitted = fitDocument(blocks)

    expect(parsePageDocument({ type: 'doc', content: blocks }).ok).toBe(false)
    expect(fitted.flag).toBe('plain-text')
    expect(parsePageDocument(fitted.document).ok).toBe(true)
    expect(toPlainText(fitted.document)).toContain('cœur')
  })

  it('coupe un texte trop gros avec une note finale, et ne perd jamais une page en silence', () => {
    const lines = Array.from(
      { length: 20_000 },
      (_, index) => `<p>${'x'.repeat(80)} ${index}</p>`,
    ).join('')
    const { blocks } = toBlocks(parseStorage(lines), {
      siteOrigin: SITE,
      spaceKey: 'DOCS',
      userOf: () => null,
      nameOf: () => '',
      pageById: () => null,
      pageByTitle: () => null,
      imageNamed: () => null,
      tally: {},
      notes: new Findings(),
    })
    const fitted = fitDocument(blocks)

    expect(fitted.flag).toBe('truncated')
    expect(parsePageDocument(fitted.document).ok).toBe(true)
    expect(toPlainText(fitted.document)).toContain('Contenu tronqué')
  })

  it('traite un corps vide ou sans contenu lisible comme un document valide', () => {
    expect(fitDocument(run('').blocks).document).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph' }],
    })
    expect(parsePageDocument(run('<p></p><p> </p>').document).ok).toBe(true)
  })
})
