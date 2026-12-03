// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { StoredCustom } from '../../fields/fields.types.js'

type Named = { id: string; name: string }

/** Le projet de destination, avec ce que la correspondance en lit. */
export type MoveTarget = {
  project: { id: string; key: string; name: string }
  types: { id: string; name: string; isEpic: boolean; isSubtask: boolean }[]
  statuses: { id: string; name: string; category: IssueStatusCategory }[]
}

/** Un type du projet d'origine et celui qui le reçoit : `to` est nul tant que personne ne l'a choisi. */
export type TypeMapping = {
  from: Named & { isEpic: boolean; isSubtask: boolean }
  to: Named | null
  /** Vrai quand le type de même nom a été trouvé sans qu'on le choisisse. */
  auto: boolean
  candidates: Named[]
}

export type StatusMapping = {
  from: Named & { category: IssueStatusCategory }
  to: Named | null
  auto: boolean
  candidates: (Named & { category: IssueStatusCategory })[]
}

/** Une valeur de champ personnalisé que le projet de destination ne peut pas porter. */
export type DroppedValue = { key: string; name: string; value: string }

/** Ce que devient un ticket du déplacement : le ticket lui-même, ou une de ses sous-tâches qui le suit. */
export type MovedTicket = {
  id: string
  key: string
  title: string
  kind: 'ticket' | 'subtask'
  typeTo: string | null
  statusTo: string | null
  /** Valeurs à ranger dans le projet de destination, par clé de champ. */
  stored: StoredCustom
  dropped: DroppedValue[]
  /** Clés des champs obligatoires du projet de destination qui n'auront pas de valeur. */
  missingRequired: string[]
}

export type MovePlan = {
  target: MoveTarget['project']
  types: TypeMapping[]
  statuses: StatusMapping[]
  tickets: MovedTicket[]
  /** Ce que le déplacement vide : le sprint, la version et l'epic du ticket (leur nom), et les enfants laissés sur place. */
  cleared: {
    sprint: string | null
    fixVersion: string | null
    epic: string | null
    detachedChildren: number
  }
  /** Vrai tant qu'un type ou un statut n'a pas de correspondance. */
  unmapped: boolean
}
