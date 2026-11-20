// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { Document } from '@jalon/editor'
import type { Editor } from '@tiptap/core'

// -- Imports internes --
import type { PageRefOptions } from '@/components/ui/organisms/types/pageEditor.types'

/** Personne que l'on peut mentionner */
export type EditorMember = {
  /** Identifiant du compte */
  id: string
  /** Nom affiché dans la mention */
  displayName: string
}

/** Ticket proposé à une référence `#CLÉ-12` */
export type IssueSuggestion = {
  key: string
  /** Titre du ticket ; vide quand seule la clé saisie est proposée */
  title: string
}

/** État du contenu que l'éditeur transmet à chaque modification */
export type EditorSnapshot = {
  /** Document conforme au schéma partagé ; nul quand l'éditeur a produit un contenu que le schéma refuse */
  document: Document | null
  /** Vrai quand le contenu ne dit rien (aucun texte, mention, référence ni filet) */
  empty: boolean
}

/** Propriétés de l'éditeur de texte riche */
export type RichTextEditorProps = {
  /** Contenu de départ ; l'éditeur le garde ensuite pour lui, rien ne l'écrase pendant la saisie */
  value: Document | null
  /** Appelé à chaque modification */
  onChange: (snapshot: EditorSnapshot) => void
  /** Comptes proposés à la saisie de `@` */
  members: readonly EditorMember[]
  /** Cherche des tickets pour la saisie de `#` ; absent, seule la clé saisie est proposée */
  searchIssues?: (query: string) => Promise<IssueSuggestion[]>
  /** Pages proposées à la saisie de `[[` ; absent, la saisie ne cite pas de page */
  pageRef?: PageRefOptions
  /** Nom du champ pour les lecteurs d'écran */
  label: string
  /** Texte affiché dans l'éditeur vide */
  placeholder?: string
  /** Détermine si l'éditeur reçoit le focus à l'affichage */
  autoFocus?: boolean
  /** Appelé par Ctrl+Entrée */
  onSubmit?: () => void
  /** Détermine si le contenu est refusé : le champ prend le style d'erreur */
  invalid?: boolean
}

/** Proposition de la liste de suggestions */
export type SuggestionItem = {
  /** Valeur de choix : un identifiant de compte ou une clé de ticket */
  id: string
  primary: string
  secondary?: string
}

/** Liste de suggestions ouverte par `@` ou `#` */
export type SuggestionMenuState = {
  kind: 'mention' | 'issueRef' | 'pageRef'
  items: SuggestionItem[]
  selected: number
  /** Position du déclencheur à l'écran */
  rect: DOMRect | null
  choose: (item: SuggestionItem) => void
}

/** Ce que l'extension de suggestion transmet à la liste : tout sauf le rang choisi, que la liste tient seule */
export type SuggestionBridgeState = Omit<SuggestionMenuState, 'selected'>

/** Rappels que l'extension de suggestion appelle pour piloter la liste */
export type SuggestionBridge = {
  open: (state: SuggestionBridgeState) => void
  update: (state: SuggestionBridgeState) => void
  close: () => void
  /** Touche pressée : vrai quand la liste l'a prise en charge */
  keyDown: (event: KeyboardEvent) => boolean
}

/** Réglage d'un nœud en ligne que l'on insère par un caractère déclencheur */
export type ReferenceNodeConfig = {
  /** Nom du nœud dans le document */
  name: 'mention' | 'issueRef' | 'pageRef'
  /** Caractère déclencheur */
  char: '@' | '#' | '[['
  /** Détermine si la saisie qui suit le déclencheur peut contenir des espaces (un titre de page) */
  allowSpaces?: boolean
  /** Attributs du nœud, avec l'attribut HTML qui les porte */
  attrs: Record<string, string>
  /** Texte affiché pour un nœud */
  display: (attrs: Record<string, string>) => string
  /** Propositions pour la saisie en cours */
  items: (query: string) => SuggestionItem[] | Promise<SuggestionItem[]>
  /** Attributs du nœud pour la proposition choisie */
  attrsOf: (item: SuggestionItem) => Record<string, string>
  bridge: SuggestionBridge
}

/** Ce que les extensions de l'éditeur reçoivent de leur composant */
export type EditorExtensionOptions = {
  placeholder: string
  getMembers: () => readonly EditorMember[]
  searchIssues: (query: string) => Promise<IssueSuggestion[]>
  /** Citation de pages ; absent, le nœud `pageRef` n'est pas saisissable */
  pageRef?: PageRefOptions
  bridge: SuggestionBridge
  onSubmit: () => void
}

/** Propriétés de l'affichage d'un document riche */
export type RichTextViewProps = {
  /** Document à afficher */
  document: Document
  /** Personnes que la personne connectée voit : les mentions s'affichent par leur nom, jamais par le libellé du document */
  members?: readonly EditorMember[]
  /** Nom de la zone pour les lecteurs d'écran ; absent, la zone n'est pas nommée */
  label?: string
}

/** Propriétés de la saisie d'un lien */
export type LinkBarProps = {
  /** Adresse du lien sous le curseur, vide s'il n'y en a pas */
  initial: string
  /** Détermine si un lien existe sous le curseur et peut être retiré */
  canRemove: boolean
  onApply: (href: string) => void
  onRemove: () => void
  onClose: () => void
}

/** Propriétés de la barre d'outils */
export type EditorToolbarProps = {
  editor: Editor
  /** Outils ajoutés après le lien : ceux d'une page (tableau, encadré, image, page citée) */
  extra?: ReactNode
}

/** Propriétés de la liste de suggestions */
export type SuggestionListProps = {
  menu: SuggestionMenuState
  /** Appelé quand la souris survole une proposition */
  onHover: (index: number) => void
}

/** Propriétés d'une mention affichée */
export type MentionChipProps = {
  /** Compte mentionné */
  userId: string
}

/** Propriétés d'une référence de page affichée */
export type PageRefChipProps = {
  /** Page citée */
  pageId: string
}
