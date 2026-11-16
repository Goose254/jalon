/** Clé d'accès telle que la connaît le serveur ; la clé publique reste en base, jamais dans une réponse. */
export type PasskeyRow = {
  id: string
  userId: string
  credentialId: string
  publicKey: Uint8Array
  counter: number
  transports: string[]
  name: string
  createdAt: Date
  lastUsedAt: Date | null
}

/** Ce qu'un titulaire voit de ses clés d'accès. */
export type PasskeyView = {
  id: string
  name: string
  transports: string[]
  createdAt: Date
  lastUsedAt: Date | null
}

export type NewPasskey = {
  userId: string
  credentialId: string
  publicKey: Uint8Array
  counter: number
  transports: string[]
  name: string
}

export type PasskeyRemoval = 'removed' | 'not_found' | 'last_factor'

export type PasskeyRefusal = 'challenge' | 'verification' | 'duplicate'

export type PasskeyRegistration =
  { ok: true; passkey: PasskeyView } | { ok: false; reason: PasskeyRefusal }

/** Compte pour lequel le défi a été émis : un enrôlement, une connexion ou une session ouverte. */
export type ChallengeScope = 'enrollment' | 'login' | 'account'
