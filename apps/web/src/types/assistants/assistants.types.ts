/** Ce qu'un assistant connecté peut faire : la lecture seule, ou la lecture et l'écriture */
export type AssistantAccess = 'read' | 'write'

/** Projet ou espace d'une limite, nommé quand il existe encore */
export type AssistantScopeItem = {
  /** Identifiant du projet ou de l'espace */
  id: string
  /** Clé, ou null quand l'élément n'existe plus */
  key: string | null
  /** Nom, ou null quand l'élément n'existe plus */
  name: string | null
}

/** Projets et espaces qu'une connexion atteint */
export type AssistantLimits = {
  /** Projets choisis */
  projects: AssistantScopeItem[]
  /** Espaces autonomes choisis */
  spaces: AssistantScopeItem[]
}

/** Un assistant connecté au compte d'une personne */
export type ConnectedAssistant = {
  /** Identifiant de la connexion */
  id: string
  /** Nom déclaré par l'application, jamais vérifié ; null quand elle n'en a pas donné */
  clientName: string | null
  /** Ce que la personne a permis */
  access: AssistantAccess
  /** Projets et espaces choisis ; null : tous ceux que la personne lit */
  limits: AssistantLimits | null
  /** Date d'approbation, au format ISO */
  createdAt: string
  /** Échéance après laquelle la personne approuve de nouveau, au format ISO */
  expiresAt: string
  /** Dernière utilisation, au format ISO, ou null */
  lastUsedAt: string | null
  /** Adresse de la dernière utilisation, ou null */
  lastUsedIp: string | null
}

/** Assistants connectés de la personne, et l'état du réglage de l'instance */
export type MyAssistants = {
  /** Vrai quand l'administrateur a activé les connexions personnelles */
  enabled: boolean
  /** Assistants connectés, y compris ceux d'avant une désactivation */
  connections: ConnectedAssistant[]
}

/** Un projet ou un espace que la personne peut choisir sur l'écran de consentement */
export type ConsentChoice = {
  /** Identifiant */
  id: string
  /** Clé */
  key: string
  /** Nom */
  name: string
}

/** Une demande d'autorisation telle que l'écran de consentement la montre */
export type ConsentRequest = {
  /** Le client tel qu'il s'est déclaré à l'inscription */
  client: {
    /** Nom déclaré, jamais vérifié ; null quand il n'en a pas donné */
    name: string | null
    /** Hôte de l'adresse de retour */
    redirectHost: string
    /** Vrai quand l'adresse de retour reste sur la machine de la personne */
    loopback: boolean
    /** Date de l'inscription de l'application sur Jalon, au format ISO */
    registeredAt: string
  }
  /** Vrai quand le client peut recevoir l'écriture */
  offersWrite: boolean
  /** Projets que la personne lit */
  projects: ConsentChoice[]
  /** Espaces autonomes que la personne lit */
  spaces: ConsentChoice[]
}

/** La décision de la personne */
export type ConsentDecision =
  | { approve: false }
  | {
      approve: true
      access: AssistantAccess
      projects?: string[]
      spaces?: string[]
    }

/** Réponse de la décision : l'adresse vers laquelle le navigateur repart */
export type ConsentOutcome = {
  /** Adresse de retour du client, avec le code ou le refus */
  redirect: string
}
