/** Statut d'une demande d'accès */
export type AccessRequestStatus = 'pending' | 'approved' | 'refused'

/** Demande d'accès d'une personne connectée par GitLab sans invitation */
export type AccessRequest = {
  id: string
  provider: string
  email: string
  name: string
  username: string | null
  status: AccessRequestStatus
  createdAt: string
  decidedAt: string | null
  decidedBy: { id: string; displayName: string } | null
}

/** Décision sur une demande */
export type AccessDecision = 'approve' | 'refuse'
