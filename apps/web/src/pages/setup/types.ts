// -- Imports bibliothèques --
import type { SetupCheck, SetupState } from '@jalon/shared'

// -- Imports internes --
import type { InvitationStage } from '@/pages/auth/invitation/types'

/** Propriétés de l'écran des vérifications */
export type WelcomeStepProps = {
  /** État de l'installation lu sur le serveur */
  state: SetupState
  /** Heure du navigateur au moment où l'état a été reçu, pour comparer son horloge à celle du serveur */
  receivedAt: number
  /** Appelé pour relire l'état */
  onRecheck: () => void
  /** Détermine si l'état est en cours de relecture */
  rechecking: boolean
  /** Appelé pour passer à l'étape suivante */
  onNext: () => void
}

/** Propriétés d'une ligne de diagnostic */
export type CheckRowProps = {
  /** Diagnostic à montrer */
  check: SetupCheck
  /** Valeurs insérées dans la phrase du diagnostic */
  values: CheckValues
}

/** Propriétés de l'écran de l'instance */
export type InstanceStepProps = {
  /** Jeton de l'installation */
  token: string
  /** État de l'installation, pour préremplir ce qui est déjà enregistré */
  state: SetupState
  /** Appelé quand l'identité est enregistrée */
  onDone: () => void
  /** Appelé quand le serveur refuse le jeton */
  onInvalid: () => void
}

/** Propriétés de l'écran du courrier */
export type MailStepProps = {
  /** Jeton de l'installation */
  token: string
  /** État de l'installation */
  state: SetupState
  /** Appelé pour passer à l'étape suivante, courrier réglé ou non */
  onDone: () => void
  /** Appelé quand le serveur refuse le jeton */
  onInvalid: () => void
}

/** Propriétés de l'écran de l'administrateur */
export type AdministratorStepProps = {
  /** Jeton de l'installation */
  token: string
  /** Appelé avec l'adresse quand le compte est créé */
  onDone: (email: string) => void
  /** Appelé quand le serveur refuse le jeton */
  onInvalid: () => void
}

/** Propriétés de l'écran de la sécurité du compte */
export type SecurityStepProps = {
  /** Jeton de l'invitation de l'administrateur */
  invitationToken: string
  /** Sous-écran affiché */
  stage: InvitationStage
  /** Appelé pour changer de sous-écran */
  onStage: (stage: InvitationStage) => void
  /** Appelé quand l'invitation est morte : retour à l'étape de l'administrateur */
  onDead: () => void
  /** Appelé quand le compte est activé et la session ouverte */
  onCompleted: () => void
}

/** Propriétés de la page d'un lien d'installation manquant ou refusé */
export type LinkProblemPageProps = {
  /** Détermine si le lien a été présenté et refusé (sinon il manque) */
  rejected: boolean
}

/** Valeurs que les phrases des diagnostics insèrent */
export type CheckValues = {
  /** Adresse du site dans le navigateur */
  browser: string
  /** Adresse que le serveur attend */
  configured: string
  /** Écart d'horloge, en minutes */
  minutes: string
}
