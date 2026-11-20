// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { isSafeHref, LINK_REL, LINK_TARGET, type InlineNode, type Mark } from '@jalon/editor'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Prose.module.css'
import { MentionChip } from '@/components/ui/organisms/editor/view/MentionChip'
import { PageRefChip } from '@/components/ui/organisms/editor/view/PageRefChip'

/** Chemin du lien court d'un ticket. */
const issuePath = (key: string): string => `/t/${encodeURIComponent(key)}`

/** Applique une marque : un lien dont l'adresse n'est plus sûre au rendu n'est qu'un texte. */
const wrap = (content: ReactNode, mark: Mark, key: string): ReactNode => {
  switch (mark.type) {
    case 'bold':
      return <strong key={key}>{content}</strong>
    case 'italic':
      return <em key={key}>{content}</em>
    case 'strike':
      return <s key={key}>{content}</s>
    case 'code':
      return <code key={key}>{content}</code>
    case 'link':
      return isSafeHref(mark.attrs.href) ? (
        <a
          key={key}
          href={mark.attrs.href}
          target={LINK_TARGET}
          rel={LINK_REL}
        >
          {content}
        </a>
      ) : (
        content
      )
  }
}

/** Rend un nœud en ligne : texte et marques, saut de ligne, mention (nom) et référence de ticket (lien) et référence de page (pastille). */
export const renderInline = (node: InlineNode, key: string): ReactNode => {
  switch (node.type) {
    case 'text': {
      // La marque de lien passe en dernier : elle enveloppe les autres.
      const marks: Mark[] = [...(node.marks ?? [])].sort(
        (a: Mark, b: Mark): number => Number(a.type === 'link') - Number(b.type === 'link'),
      )

      return marks.reduce<ReactNode>(
        (content: ReactNode, mark: Mark, index: number): ReactNode =>
          wrap(content, mark, `${key}-${index}`),
        node.text,
      )
    }
    case 'hardBreak':
      return <br key={key} />
    case 'mention':
      return (
        <MentionChip
          key={key}
          userId={node.attrs.userId}
        />
      )
    case 'pageRef':
      return (
        <PageRefChip
          key={key}
          pageId={node.attrs.pageId}
        />
      )
    case 'issueRef':
      return (
        <Link
          key={key}
          to={issuePath(node.attrs.key)}
          className={classes['issueRef']}
        >
          {node.attrs.key}
        </Link>
      )
  }
}
