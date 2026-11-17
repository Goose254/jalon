/** Propriétés de l'état d'échec d'un chargement */
export type ProjectFailureProps = {
  /** Erreur du chargement ; un refus d'accès (403) donne l'état « accès refusé » */
  error: Error
  /** Relance le chargement */
  onRetry: () => void
}
