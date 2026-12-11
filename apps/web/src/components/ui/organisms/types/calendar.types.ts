// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { EpicColor } from '@jalon/shared'

// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Affichage du calendrier : un mois en grille de semaines, ou une semaine */
export type CalendarViewMode = 'month' | 'week'

/** Période affichée : un mois `AAAA-MM`, ou une semaine ISO `AAAA-Www` */
export type CalendarPeriod = { view: 'month'; month: string } | { view: 'week'; week: string }

/** Un jour de la grille */
export type CalendarDay = {
  /** Date `AAAA-MM-JJ` */
  date: string
  /** Détermine si le jour appartient au mois affiché ; toujours vrai en semaine */
  inPeriod: boolean
}

/** Une rangée de la grille : sept jours, du lundi au dimanche, et le numéro de semaine ISO */
export type CalendarWeek = {
  number: number
  days: CalendarDay[]
}

/** Un élément daté : un ticket, placé à son échéance */
export type CalendarItem = {
  id: string
  /** Jour où l'élément se place, `AAAA-MM-JJ` */
  date: string
  /** Début de sa période, quand il en a une ; `null` sinon */
  start: string | null
  /** Repère court, toujours entier (la clé d'un ticket) */
  label: string
  /** Titre, rogné quand la place manque */
  title: string
  /** Adresse ouverte au clic */
  href: string
  /** Icône devant le repère */
  icon?: ReactNode
  /** Texte de l'état, lu par les lecteurs d'écran et montré en info-bulle */
  statusLabel: string
  /** Ton de l'état */
  tone: StatusTone
  /** Couleur du liseré, celle d'un epic ; `null` sans liseré */
  edge: EpicColor | null
  /** Détermine si l'élément est terminé : barré et atténué */
  done: boolean
  /** Détermine si l'élément est en retard : marqué d'une icône et d'un texte */
  overdue: boolean
  /** Détermine si l'élément peut changer de jour */
  movable: boolean
}

/** Une bande sur plusieurs jours, un sprint par exemple */
export type CalendarBand = {
  id: string
  label: string
  start: string
  end: string
}

/** Un repère sur un jour, une version par exemple */
export type CalendarMarker = {
  id: string
  label: string
  date: string
  href?: string
}

/** Un intervalle de jours, bornes comprises */
export type CalendarInterval = { id: string; start: string; end: string }

/** Un segment de barre dans une rangée : sa colonne, sa longueur, sa ligne, et s'il continue hors de la rangée */
export type CalendarSegment = {
  id: string
  column: number
  length: number
  lane: number
  continuesBefore: boolean
  continuesAfter: boolean
}

/** Liste des éléments sans date, à côté de la grille */
export type CalendarUndated = {
  title: string
  items: readonly CalendarItem[]
  /** Nombre total, au-delà des éléments servis */
  total: number
  /** Lien ou texte sous la liste */
  footer?: ReactNode
}

/** Propriétés du calendrier */
export type CalendarProps = {
  /** Nom de la grille, lu par les lecteurs d'écran */
  label: string
  period: CalendarPeriod
  /** Aujourd'hui, `AAAA-MM-JJ`, dans le fuseau de la personne */
  today: string
  /** Appelé avec la période à afficher */
  onPeriodChange: (period: CalendarPeriod) => void
  items: readonly CalendarItem[]
  bands?: readonly CalendarBand[]
  markers?: readonly CalendarMarker[]
  /** Détermine si les éléments qui ont un début s'étendent en barres sur leurs jours (en mois) */
  showPeriods?: boolean
  /** Appelé par l'interrupteur « Afficher les périodes » ; absent, pas d'interrupteur */
  onShowPeriods?: (show: boolean) => void
  /** Appelé quand un élément est déposé sur un jour ; absent, rien ne se glisse */
  onMove?: (item: CalendarItem, date: string) => void
  /** Appelé par l'action « Changer l'échéance » du menu d'un élément déplaçable */
  onRequestMove?: (item: CalendarItem) => void
  undated?: CalendarUndated
  /** Outils au-dessus de la grille : filtres, export */
  toolbar?: ReactNode
  /** Nombre d'éléments d'un jour, en toutes lettres ; par défaut « n éléments » */
  countLabel?: (count: number) => string
  /** Libellé de l'action qui change le jour d'un élément ; par défaut « Changer la date » */
  moveLabel?: string
  /** Message annoncé dans la région polie du calendrier */
  announcement?: string
  /** Détermine si la lecture est en cours */
  busy?: boolean
}

/** Valeurs du titre d'une semaine : son numéro ISO, son lundi et son dimanche écrits */
export type WeekTitleValues = { number: number; from: string; to: string }

/** Propriétés de l'en-tête du calendrier */
export type CalendarHeaderProps = {
  period: CalendarPeriod
  today: string
  headingId: string
  onPeriodChange: (period: CalendarPeriod) => void
  showPeriods?: boolean
  onShowPeriods?: (show: boolean) => void
}

/** Ce que les cellules et les éléments lisent du calendrier */
export type CalendarContextValue = {
  today: string
  view: CalendarViewMode
  showPeriods: boolean
  draggable: boolean
  /** Nombre d'éléments d'un jour, en toutes lettres (« 3 tickets ») */
  countLabel: (count: number) => string
  moveLabel: string
  onRequestMove?: (item: CalendarItem) => void
}

/** Propriétés de la grille */
export type CalendarGridProps = {
  label: string
  headingId: string
  weeks: readonly CalendarWeek[]
  byDay: ReadonlyMap<string, readonly CalendarItem[]>
  spans: readonly CalendarItem[]
  bands: readonly CalendarBand[]
  markers: readonly CalendarMarker[]
  compact: boolean
  selected: string
  onSelect: (date: string) => void
  /** Appelé avec le jour que le clavier atteint, dans la grille ou hors d'elle */
  onNavigate: (date: string) => void
  focusDate: string | null
  onFocused: () => void
}

/** Propriétés d'une rangée de la grille */
export type CalendarWeekRowProps = {
  week: CalendarWeek
  byDay: ReadonlyMap<string, readonly CalendarItem[]>
  spans: readonly CalendarItem[]
  bands: readonly CalendarBand[]
  markers: readonly CalendarMarker[]
  compact: boolean
  active: string
  selected: string
  onSelect: (date: string) => void
}

/** Propriétés d'une cellule de jour */
export type CalendarDayCellProps = {
  day: CalendarDay
  items: readonly CalendarItem[]
  /** Éléments qui commencent dans cette cellule et s'y dessinent en barres */
  segments: readonly CalendarSpanDraw[]
  markers: readonly CalendarMarker[]
  /** Nombre d'éléments dont c'est le jour, barres comprises */
  count: number
  compact: boolean
  active: boolean
  selected: boolean
  onSelect: (date: string) => void
}

/** Une barre à dessiner : le segment et ce qu'il représente */
export type CalendarSpanDraw = {
  segment: CalendarSegment
  item?: CalendarItem
  band?: CalendarBand
}

/** Propriétés d'un élément */
export type CalendarItemChipProps = {
  item: CalendarItem
  /** Détermine si l'élément est atteignable à la tabulation */
  tabbable: boolean
  /** Identifiant du glisser ; absent, l'élément ne se glisse pas */
  dragId?: string
}

/** Propriétés d'une barre */
export type CalendarSpanProps = {
  draw: CalendarSpanDraw
  tabbable: boolean
}

/** Propriétés du bouton « + n autres » */
export type CalendarOverflowProps = {
  date: string
  items: readonly CalendarItem[]
  hidden: number
  tabbable: boolean
}

/** Propriétés de la liste du jour choisi, sur un téléphone */
export type CalendarAgendaProps = {
  date: string
  items: readonly CalendarItem[]
  bands: readonly CalendarBand[]
  markers: readonly CalendarMarker[]
}

/** Propriétés de la liste des éléments sans date */
export type CalendarUndatedListProps = {
  undated: CalendarUndated
}
