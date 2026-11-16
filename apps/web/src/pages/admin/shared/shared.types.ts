/** Propriétés de l'état d'échec d'un chargement */
export type AdminFailureProps = {
  /** Erreur du chargement ; un refus d'accès (403) donne l'état « accès refusé » */
  error: Error
  /** Relance le chargement */
  onRetry: () => void
}

/** Propriétés de l'état de chargement d'un tableau */
export type TableSkeletonProps = {
  /** Nombre de lignes factices */
  rows?: number
}

/** Propriétés de l'identité d'une personne */
export type PersonCellProps = {
  /** Nom affiché */
  name: string
  /** Adresse e-mail, sous le nom */
  email: string
  /** Détermine si la pastille « Administrateur » suit le nom */
  isAdmin?: boolean
}
