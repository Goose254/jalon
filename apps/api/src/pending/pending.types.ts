export type PendingStage = 'login' | 'enrollment'

/**
 * Contenu d'un état en attente. Il ne donne accès qu'à l'étape suivante : l'étape `login` attend le
 * second facteur, l'étape `enrollment` attend la fin de l'enrôlement.
 */
export type PendingData = {
  stage: PendingStage
  userId: string
  /** Invitation en cours d'acceptation (étape `enrollment`), sinon `null`. */
  invitationId: string | null
  /** Le code de l'authentificateur a été confirmé pendant cet enrôlement. */
  totpConfirmed: boolean
  /** Les codes de secours ont été délivrés pendant cet enrôlement. */
  recoveryIssued: boolean
  createdAt: number
}

export type CreatePendingInput = {
  stage: PendingStage
  userId: string
  invitationId?: string
}
