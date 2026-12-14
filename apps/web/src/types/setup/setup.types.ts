// -- Imports bibliothèques --
import type {
  DateFormat,
  Language,
  MailSettingsInput,
  MailTestResult,
  SetupCheck,
  SetupState,
} from '@jalon/shared'

/** Réponse de GET /api/setup/state */
export type { SetupState, SetupCheck }

/** Identité de l'instance saisie à l'étape « Instance » */
export type SetupInstanceInput = {
  /** Nom affiché */
  name: string
  /** Fuseau horaire IANA */
  timezone: string
  /** Format des dates */
  dateFormat: DateFormat
  /** Langue des nouveaux comptes et des écrans hors connexion */
  language: Language
}

/** Courrier sortant saisi à l'étape « Courriel » */
export type SetupMailInput = MailSettingsInput

/** Premier administrateur saisi à l'étape « Administrateur » */
export type SetupAdministratorInput = {
  /** Adresse e-mail du compte */
  email: string
  /** Nom affiché du compte */
  displayName: string
}

/** Résultat d'un essai de courrier */
export type SetupMailTest = MailTestResult

/** Étapes de l'installation, dans l'ordre */
export type SetupStepName = 'welcome' | 'instance' | 'mail' | 'administrator' | 'security'

/** État d'un diagnostic ajouté côté navigateur */
export type ClientCheckStatus = 'ok' | 'warning' | 'failure'
