/** Propriétés de la page d'échec de session */
export type SessionFailureProps = {
  /** Appelé pour relancer la demande de session */
  onRetry: () => void
}
