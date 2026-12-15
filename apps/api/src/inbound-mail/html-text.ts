/*
 * Texte d'un courriel HTML, sans rien interpréter : le découpeur lit le flux une fois, sans construire d'arbre ni de
 * pile (une imbrication démesurée ne coûte rien de plus), sans charger quoi que ce soit (ni image, ni feuille de
 * style, ni script). Seul le texte visible reste, un bloc par ligne ; les
 * lignes d'une citation (`blockquote`) sont préfixées de `> ` pour que le retrait des citations les reconnaisse.
 */

// -- Imports bibliothèques --
import { Tokenizer } from 'htmlparser2'
import type { TokenizerCallbacks } from 'htmlparser2'

/** Éléments dont le contenu n'est jamais du texte à lire. */
const SKIPPED = new Set([
  'script',
  'style',
  'head',
  'title',
  'template',
  'noscript',
  'svg',
  'math',
  'object',
  'iframe',
  'select',
])

const BLOCKS = new Set([
  'p',
  'div',
  'section',
  'article',
  'header',
  'footer',
  'main',
  'aside',
  'nav',
  'table',
  'tr',
  'ul',
  'ol',
  'dl',
  'dt',
  'dd',
  'pre',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'blockquote',
  'address',
  'figure',
])

/** Convertit un corps HTML en texte brut, borné à `maxLength` caractères. */
export const htmlToText = (html: string, maxLength: number): string => {
  const lines: string[] = []
  let current = ''
  let skipped = 0
  let quoted = 0
  let preformatted = 0
  let length = 0

  const breakLine = (): void => {
    lines.push(current.trimEnd())
    current = ''
  }
  // Un bloc ne commence une ligne que si la ligne en cours porte déjà du texte.
  const softBreak = (): void => {
    if (current.replace(/^> /, '').trim() !== '') {
      breakLine()
    }
  }
  const append = (text: string): void => {
    if (length >= maxLength || text === '') {
      return
    }
    if (current === '' && quoted > 0) {
      current = '> '
    }
    const piece = text.slice(0, maxLength - length)
    current += piece
    length += piece.length
  }

  const open = (name: string): void => {
    if (SKIPPED.has(name)) {
      skipped += 1
    } else if (name === 'br') {
      breakLine()
    } else if (name === 'li') {
      softBreak()
      append('- ')
    } else if (BLOCKS.has(name)) {
      softBreak()
    }
    if (name === 'blockquote') {
      quoted += 1
    }
    if (name === 'pre') {
      preformatted += 1
    }
  }
  const close = (name: string): void => {
    if (SKIPPED.has(name)) {
      skipped = Math.max(0, skipped - 1)
    } else if (BLOCKS.has(name) || name === 'li') {
      softBreak()
    }
    if (name === 'blockquote') {
      quoted = Math.max(0, quoted - 1)
    }
    if (name === 'pre') {
      preformatted = Math.max(0, preformatted - 1)
    }
  }
  const text = (piece: string): void => {
    if (skipped > 0) {
      return
    }
    if (preformatted > 0) {
      piece.split('\n').forEach((part, index) => {
        if (index > 0) {
          breakLine()
        }
        append(part)
      })

      return
    }
    const collapsed = piece.replace(/\s+/g, ' ')
    append(current.endsWith(' ') || current === '' ? collapsed.trimStart() : collapsed)
  }
  const ignore = (): void => undefined
  const callbacks: TokenizerCallbacks = {
    onopentagname: (start, end) => open(html.slice(start, end).toLowerCase()),
    onclosetag: (start, end) => close(html.slice(start, end).toLowerCase()),
    ontext: (start, end) => text(html.slice(start, end)),
    ontextentity: (codepoint) => text(String.fromCodePoint(codepoint)),
    onattribdata: ignore,
    onattribentity: ignore,
    onattribend: ignore,
    onattribname: ignore,
    oncdata: ignore,
    oncomment: ignore,
    ondeclaration: ignore,
    onend: ignore,
    onopentagend: ignore,
    onprocessinginstruction: ignore,
    onselfclosingtag: ignore,
  }
  const tokenizer = new Tokenizer({ decodeEntities: true }, callbacks)
  tokenizer.write(html)
  tokenizer.end()
  softBreak()

  return lines
    .map((line) => line.replace(/\u00a0/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
