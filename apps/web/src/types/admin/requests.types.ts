/** Statut d'une demande d'accès */
export type AccessRequestStatus = 'pending' | 'approved' | 'refused'

/** Compte de personne qui porte déjà l'adresse d'une demande en attente */
export type ExistingAccount = {
  id: string
  displayName: string
  status: 'invited' | 'active' | 'deactivated'
  /** Détermine si l'approbation peut associer l'identité à ce compte */
  linkable: boolean
}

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
  /** Le compte qui porte déjà cette adresse (demande en attente seulement), sinon null */
  existingAccount: ExistingAccount | null
}

/** Décision sur une demande */
export type AccessDecision = 'approve' | 'refuse'
