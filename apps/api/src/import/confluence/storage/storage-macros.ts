/*
 * Les macros du format de stockage (`ac:structured-macro`). Connues : code, encadrés (info, note, warning, tip,
 * panel), conteneurs de mise en page, statut et ticket Jira. Toute autre macro est gardée par le texte de son corps et
 * comptée par son nom.
 */

// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { CalloutKind, PageBlockNode } from '@jalon/editor'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { childNamed, childrenNamed, textOf } from './storage-tree.js'
import type { XElement } from './storage-tree.js'
import { collapse, count, textNode } from './storage-types.js'
import type { ConvertContext, Sink } from './storage-types.js'

const CALLOUTS: Record<string, CalloutKind> = {
  info: 'info',
  note: 'note',
  warning: 'warning',
  tip: 'success',
  panel: 'note',
}

/** Macros dont le corps garde sa place dans la page, sans être comptées. */
const CONTAINERS = new Set(['expand', 'ui-expand', 'section', 'column', 'excerpt', 'details'])

const LANGUAGE = /^[A-Za-z0-9#+_.-]{1,30}$/

const parameters = (macro: XElement): Record<string, string> =>
  Object.fromEntries(
    childrenNamed(macro, 'ac:parameter').map((param) => [
      param.attrs['ac:name'] ?? '',
      textOf(param).trim(),
    ]),
  )

const paragraph = (text: string): PageBlockNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
})

/** Les lignes non vides d'un texte, un paragraphe chacune. */
const lines = (text: string): PageBlockNode[] =>
  text
    .split(/\r?\n/)
    .map((line) => collapse(line).trim())
    .filter((line) => line !== '')
    .map(paragraph)

const codeBlock = (macro: XElement, language: string | undefined): PageBlockNode => {
  const body = childNamed(macro, 'ac:plain-text-body')
  const text = (body === null ? '' : textOf(body)).replace(/^\n+|\n+$/g, '')

  return {
    type: 'codeBlock',
    ...(language !== undefined && LANGUAGE.test(language) ? { attrs: { language } } : {}),
    ...(text === '' ? {} : { content: [{ type: 'text' as const, text }] }),
  }
}

/** Le corps riche d'une macro en blocs ; au moins un paragraphe, car un encadré ne peut pas être vide. */
const richBody = (macro: XElement, ctx: ConvertContext): PageBlockNode[] => {
  const body = childNamed(macro, 'ac:rich-text-body')
  const blocks = body === null ? [] : ctx.blocks(body.children)

  return blocks.length > 0 ? blocks : [{ type: 'paragraph' }]
}

/** Convertit une macro dans `sink`. */
export const macro = (el: XElement, ctx: ConvertContext, sink: Sink): void => {
  const name = el.attrs['ac:name'] ?? ''
  const params = parameters(el)
  const callout = CALLOUTS[name]
  if (name === 'code' || name === 'noformat') {
    sink.block(codeBlock(el, name === 'code' ? params['language'] : undefined))
  } else if (callout !== undefined) {
    const title = collapse(params['title'] ?? '').trim()
    const body = richBody(el, ctx)
    const head: PageBlockNode[] =
      title === ''
        ? []
        : [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: title, marks: [{ type: 'bold' }] }],
            },
          ]
    sink.block({ type: 'callout', attrs: { kind: callout }, content: [...head, ...body] })
  } else if (CONTAINERS.has(name)) {
    const title = collapse(params['title'] ?? '').trim()
    if (title !== '') {
      sink.block({
        type: 'paragraph',
        content: [{ type: 'text', text: title, marks: [{ type: 'bold' }] }],
      })
    }
    const body = childNamed(el, 'ac:rich-text-body')
    ctx.blocks(body?.children ?? []).forEach(sink.block)
  } else if (name === 'status') {
    textNode(collapse(params['title'] ?? ''), []).forEach(sink.inline)
  } else if (name === 'jira' && parseIssueKey(params['key']) !== null) {
    sink.inline({ type: 'issueRef', attrs: { key: params['key'] as string } })
  } else {
    count(ctx.tally, name === '' ? 'unnamed macro' : name)
    const rich = childNamed(el, 'ac:rich-text-body')
    const plain = childNamed(el, 'ac:plain-text-body')
    const text =
      rich !== null
        ? toPlainText({ type: 'doc', content: ctx.blocks(rich.children) })
        : plain === null
          ? ''
          : textOf(plain)
    lines(text).forEach(sink.block)
  }
}
