// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { TimeMutations } from '@/hooks/time/types'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import type { TicketTime, TimeFigures, WorkLog } from '@/types/time/time.types'

/** Ce que la personne connectée peut faire du temps d'un ticket ; le serveur décide, l'interface montre ou cache */
export type TimeAccess = {
  /** Saisir du temps */
  log: boolean
  /** Poser l'estimation */
  estimate: boolean
}

/** Avancement d'un temps saisi contre son estimation, en mots et en teinte */
export type TimeProgress = {
  tone: StatusTone
  /** Phrase équivalente de la barre : le reste ou le dépassement ; vide sans estimation */
  text: string
  /** Vrai quand le temps saisi dépasse l'estimation */
  over: boolean
}

/** Propriétés des lignes de temps de la colonne latérale */
export type TimeRowsProps = {
  time: TicketTime
  mutations: TimeMutations
  access: TimeAccess
}

/** Propriétés du résumé « temps passé » : le temps saisi, la barre et le reste */
export type TimeSummaryProps = {
  figures: TimeFigures
}

/** Propriétés de l'éditeur sur place de l'estimation */
export type EstimateEditorProps = {
  value: number | null
  saving: boolean
  onSave: (minutes: number | null) => Promise<boolean>
  close: () => void
}

/** Propriétés de la boîte de saisie du temps : une nouvelle saisie, ou la modification de `entry` */
export type LogTimeDialogProps = {
  opened: boolean
  /** Numéro de l'ouverture : quand il change, le brouillon repart des valeurs de départ */
  round: number
  onClose: () => void
  mutations: TimeMutations
  /** Aujourd'hui dans le fuseau de la personne : la date proposée et la plus tardive acceptée */
  today: string
  entry?: WorkLog
}

/** Brouillon de la boîte de saisie, tel que la personne le tape */
export type TimeDraft = {
  duration: string
  workedOn: string
  note: string
}

/** Erreurs du brouillon, par champ */
export type TimeDraftErrors = {
  duration?: string
  workedOn?: string
}

/** Propriétés de l'onglet « Temps » du ticket */
export type TimeSectionProps = {
  context: TicketContext
}

/** Propriétés d'une saisie de la liste */
export type TimeEntryItemProps = {
  entry: WorkLog
  mutations: TimeMutations
  today: string
  /** Appelé après la suppression : le focus va ailleurs, la ligne disparaît */
  onRemoved: () => void
}
