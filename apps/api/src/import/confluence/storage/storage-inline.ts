/*
 * Les éléments en ligne du format de stockage : mise en forme, liens, mentions, références de page et de ticket,
 * images, émoticônes et dates. Un lien vers une page non importée devient son texte ; une image d'adresse externe
 * devient un lien, jamais une image.
 */

// -- Imports bibliothèques --
import { IMAGE_ALT_MAX_LENGTH, IMAGE_WIDTH_MAX, isSafeHref } from '@jalon/editor'
import type { Mark, PageInlineNode } from '@jalon/editor'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { childNamed, textOf } from './storage-tree.js'
import type { XElement } from './storage-tree.js'
import { collapse, textNode, withMark } from './storage-types.js'
import type { ConvertContext, Sink } from './storage-types.js'

const UNKNOWN_USER = 'Utilisateur inconnu'

const BOLD: Mark = { type: 'bold' }
const ITALIC: Mark = { type: 'italic' }
const STRIKE: Mark = { type: 'strike' }
const CODE: Mark = { type: 'code' }

/** Le nom d'une personne pour le texte : celui de Confluence, sinon un libellé neutre. */
const nameOrUnknown = (ctx: ConvertContext, accountId: string): string =>
  ctx.nameOf(accountId) || UNKNOWN_USER

/** Une mention de compte : l'utilisateur Jalon relié, sinon le nom d'affichage en texte. */
export const mentionOf = (
  ctx: ConvertContext,
  accountId: string,
  marks: readonly Mark[],
): PageInlineNode[] => {
  const userId = ctx.userOf(accountId)
  const name = nameOrUnknown(ctx, accountId)
  if (userId === null) {
    return textNode(name, marks)
  }

  return [{ type: 'mention', attrs: { userId, label: name.slice(0, 200) } }]
}

/** L'identifiant de page d'une adresse du site (`/wiki/spaces/CLE/pages/123/Titre`, `viewpage.action?pageId=123`). */
const pageIdOfUrl = (url: URL): string | null => {
  const parts = url.pathname.split('/').filter((part) => part !== '')
  const at = parts.indexOf('pages')
  const segment = at >= 0 ? parts[at + 1] : undefined
  if (segment !== undefined && /^\d+$/.test(segment)) {
    return segment
  }

  return url.pathname.endsWith('/viewpage.action') ? url.searchParams.get('pageId') : null
}

/** La clé de ticket d'une adresse `/browse/CLE-12` du site. */
const issueKeyOfUrl = (url: URL): string | null => {
  const parts = url.pathname.split('/').filter((part) => part !== '')

  return parts[0] === 'browse' && parseIssueKey(parts[1]) !== null ? (parts[1] ?? null) : null
}

/** Un lien `<a>` : référence de page ou de ticket du site, lien externe gardé, sinon le texte seul. */
const anchor = (
  el: XElement,
  ctx: ConvertContext,
  sink: Sink,
  marks: readonly Mark[],
  walk: (nodes: XElement['children'], marks: readonly Mark[]) => void,
): void => {
  let url: URL | null = null
  try {
    url = new URL(el.attrs['href'] ?? '', ctx.siteOrigin)
  } catch {
    // Adresse illisible : le texte reste.
  }
  if (url === null) {
    walk(el.children, marks)

    return
  }
  if (url.origin === ctx.siteOrigin) {
    const key = issueKeyOfUrl(url)
    if (key !== null) {
      sink.inline({ type: 'issueRef', attrs: { key } })

      return
    }
    const pageId = pageIdOfUrl(url)
    if (pageId !== null) {
      const target = ctx.pageById(pageId)
      if (target === null) {
        ctx.notes.add('links to pages that are not imported, kept as text')
        walk(el.children, marks)
      } else {
        sink.inline({ type: 'pageRef', attrs: { pageId: target } })
      }

      return
    }
  }
  if (!isSafeHref(url.href)) {
    walk(el.children, marks)

    return
  }
  walk(el.children, withMark(marks, { type: 'link', attrs: { href: url.href } }))
}

/** Le texte d'un lien Confluence : son corps, sinon la valeur de repli. */
const linkText = (el: XElement, fallback: string): string => {
  const body = childNamed(el, 'ac:plain-text-link-body') ?? childNamed(el, 'ac:link-body')

  return collapse(body === null ? '' : textOf(body)).trim() || fallback
}

/** Un `<ac:link>` : mention, page, pièce jointe, espace ou ancre. */
const confluenceLink = (
  el: XElement,
  ctx: ConvertContext,
  sink: Sink,
  marks: readonly Mark[],
): void => {
  const user = childNamed(el, 'ri:user')
  if (user !== null) {
    const accountId = user.attrs['ri:account-id'] ?? user.attrs['ri:userkey'] ?? ''
    mentionOf(ctx, accountId, marks).forEach(sink.inline)

    return
  }
  const page = childNamed(el, 'ri:page')
  if (page !== null) {
    const title = page.attrs['ri:content-title'] ?? ''
    const target = ctx.pageByTitle(page.attrs['ri:space-key'] ?? ctx.spaceKey, title)
    if (target !== null) {
      sink.inline({ type: 'pageRef', attrs: { pageId: target } })

      return
    }
    ctx.notes.add('links to pages that are not imported, kept as text')
    textNode(collapse(linkText(el, title)), marks).forEach(sink.inline)

    return
  }
  const file = childNamed(el, 'ri:attachment')
  const fallback = file?.attrs['ri:filename'] ?? ''
  textNode(collapse(linkText(el, fallback)), marks).forEach(sink.inline)
}

const EMOTICONS: Record<string, string> = {
  smile: ':)',
  sad: ':(',
  cheeky: ':P',
  laugh: ':D',
  wink: ';)',
  'thumbs-up': '(y)',
  'thumbs-down': '(n)',
  information: '(i)',
  tick: '(ok)',
  cross: '(x)',
  warning: '(!)',
}

/** Une image : l'image rangée de la pièce jointe de la page, ou un lien (adresse externe), ou son nom en texte. */
const image = (el: XElement, ctx: ConvertContext, sink: Sink, marks: readonly Mark[]): void => {
  const alt = (el.attrs['ac:alt'] ?? '').slice(0, IMAGE_ALT_MAX_LENGTH)
  const file = childNamed(el, 'ri:attachment')
  const external = childNamed(el, 'ri:url')
  if (external !== null) {
    const href = external.attrs['ri:value'] ?? ''
    ctx.notes.add('external images, kept as links')
    if (isSafeHref(href)) {
      textNode(alt || href, withMark(marks, { type: 'link', attrs: { href } })).forEach(sink.inline)
    }

    return
  }
  const name = file?.attrs['ri:filename'] ?? ''
  const attachmentId =
    file !== null && childNamed(file, 'ri:page') === null ? ctx.imageNamed(name) : null
  if (attachmentId === null) {
    ctx.notes.add('images whose attachment is not imported, kept as their name')
    textNode(collapse(alt || name), marks).forEach(sink.inline)

    return
  }
  const width = Number(el.attrs['ac:width'])
  sink.block({
    type: 'image',
    attrs: {
      attachmentId,
      ...(alt === '' ? {} : { alt }),
      ...(Number.isInteger(width) && width >= 1 && width <= IMAGE_WIDTH_MAX ? { width } : {}),
    },
  })
}

const STRIKE_STYLE = 'line-through'

/** Les marques qu'un élément de mise en forme ajoute à son contenu. */
const marksFor = (el: XElement, marks: readonly Mark[]): Mark[] => {
  switch (el.name) {
    case 'strong':
    case 'b':
      return withMark(marks, BOLD)
    case 'em':
    case 'i':
      return withMark(marks, ITALIC)
    case 'code':
    case 'tt':
      return withMark(marks, CODE)
    case 'del':
    case 's':
    case 'strike':
      return withMark(marks, STRIKE)
    case 'span':
      return (el.attrs['style'] ?? '').includes(STRIKE_STYLE) ? withMark(marks, STRIKE) : [...marks]
    default:
      return [...marks]
  }
}

/** Les éléments dont le contenu garde sa place, avec leurs marques (la mise en forme sans équivalent est perdue, le texte reste). */
export const FORMATTING = new Set([
  'strong',
  'b',
  'em',
  'i',
  'code',
  'tt',
  'del',
  's',
  'strike',
  'span',
  'u',
  'sub',
  'sup',
  'small',
  'big',
  'font',
  'mark',
  'ac:inline-comment-marker',
  'ac:link-body',
])

/**
 * Convertit un élément en ligne dans `sink` ; rend `false` quand ce n'est pas un élément en ligne. `walk` convertit
 * des enfants avec des marques données.
 */
export const inlineElement = (
  el: XElement,
  ctx: ConvertContext,
  sink: Sink,
  marks: readonly Mark[],
  walk: (nodes: XElement['children'], marks: readonly Mark[]) => void,
): boolean => {
  if (FORMATTING.has(el.name)) {
    walk(el.children, marksFor(el, marks))
  } else if (el.name === 'a') {
    anchor(el, ctx, sink, marks, walk)
  } else if (el.name === 'br') {
    sink.inline({ type: 'hardBreak' })
  } else if (el.name === 'ac:link') {
    confluenceLink(el, ctx, sink, marks)
  } else if (el.name === 'ac:image') {
    image(el, ctx, sink, marks)
  } else if (el.name === 'ac:emoticon') {
    const short = el.attrs['ac:emoji-shortname']
    const name = el.attrs['ac:name'] ?? ''
    textNode(short ?? EMOTICONS[name] ?? (name === '' ? '' : `(${name})`), marks).forEach(
      sink.inline,
    )
  } else if (el.name === 'time') {
    textNode(el.attrs['datetime'] ?? '', marks).forEach(sink.inline)
  } else if (el.name === 'ac:placeholder') {
    // Indication d'un modèle : aucun contenu.
  } else {
    return false
  }

  return true
}

/** Les comptes cités par les mentions d'un arbre : leurs noms sont demandés avant la conversion. */
export const accountIdsIn = (nodes: readonly XElement['children'][number][]): string[] => {
  const found = new Set<string>()
  const stack = [...nodes]
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node.kind !== 'element') {
      continue
    }
    if (node.name === 'ri:user') {
      const id = node.attrs['ri:account-id'] ?? node.attrs['ri:userkey']
      if (id !== undefined && id !== '') {
        found.add(id)
      }
    }
    stack.push(...node.children)
  }

  return [...found]
}
