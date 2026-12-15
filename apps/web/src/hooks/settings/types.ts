// -- Imports bibliothèques --
import type {
  GeneralSettingsInput,
  InboundMailSettingsInput,
  InboundTestResult,
  MailSettingsInput,
  MailTestResult,
  OidcSettingsInput,
  OidcTestResult,
} from '@jalon/shared'
import type { UseMutationResult } from '@tanstack/react-query'

/** Écritures et essais des paramètres de l'instance */
export type SettingsMutations = {
  /** Écrit le nom, le fuseau et le format de date */
  saveGeneral: UseMutationResult<unknown, Error, GeneralSettingsInput>
  /** Écrit le courrier sortant */
  saveMail: UseMutationResult<unknown, Error, MailSettingsInput>
  /** Efface la configuration du courrier */
  clearMail: UseMutationResult<unknown, Error, void>
  /** Envoie un message d'essai à l'administrateur connecté */
  testMail: UseMutationResult<MailTestResult, Error, void>
  /** Écrit la connexion unique */
  saveSso: UseMutationResult<unknown, Error, OidcSettingsInput>
  /** Efface la connexion unique */
  clearSso: UseMutationResult<unknown, Error, void>
  /** Essaie un émetteur ; sans adresse, celui qui est enregistré */
  testSso: UseMutationResult<OidcTestResult, Error, string | undefined>
}

/** Écriture et essai de la section du courriel entrant */
export type InboundMailMutations = {
  /** Écrit la section ; sans mot de passe, celui qui est enregistré reste */
  save: UseMutationResult<unknown, Error, InboundMailSettingsInput>
  /** Se connecte à la boîte enregistrée */
  test: UseMutationResult<InboundTestResult, Error, void>
}
