import type { PageIcon, PageIconColor, PageKind } from '@jalon/shared'

/** Une page ou un dossier lié : de quoi l'afficher et l'ouvrir. */
export type PageLink = {
  kind: 'page'
  id: string
  title: string
  pageKind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  spaceId: string
  spaceKey: string
}

/** Un ticket lié : sa clé, son titre et son projet. */
export type IssueLink = {
  kind: 'issue'
  id: string
  key: string
  title: string
  projectId: string
  number: number
}

export type ReferenceItem = PageLink | IssueLink

/** Un côté d'une référence : une page ou un ticket. */
export type ReferenceEnd = { kind: 'page' | 'issue'; id: string }
