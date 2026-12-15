// -- Imports bibliothèques --
import type { DateFormat, Language, MailInAfter, MailInSecurity, MailSecurity } from '@jalon/shared'

/** Brouillon du nom, du fuseau, du format de date et de la langue par défaut */
export type GeneralDraft = {
  /** Nom de l'instance */
  name: string
  /** Fuseau horaire IANA */
  timezone: string
  /** Format des dates */
  dateFormat: DateFormat
  /** Langue des nouveaux comptes et des écrans hors connexion */
  language: Language
}

/** Brouillon du courrier sortant ; le mot de passe n'est jamais prérempli */
export type MailDraft = {
  /** Serveur de courrier */
  host: string
  /** Port, tel que saisi */
  port: string
  /** Mode de chiffrement */
  security: MailSecurity
  /** Compte du serveur, vide sans authentification */
  user: string
  /** Mot de passe saisi ; vide, celui qui est enregistré est gardé */
  password: string
  /** Nom de l'expéditeur, vide pour celui de l'instance */
  fromName: string
  /** Adresse de l'expéditeur */
  fromAddress: string
}

/** Propriétés des champs du nom, du fuseau et du format de date */
export type GeneralFieldsProps = {
  /** Valeurs saisies */
  draft: GeneralDraft
  /** Appelé avec le brouillon modifié */
  onChange: (draft: GeneralDraft) => void
  /** Détermine si la saisie est désactivée */
  disabled?: boolean
  /** Détermine si le nom est signalé comme manquant */
  nameMissing?: boolean
}

/** Propriétés des champs du courrier */
export type MailFieldsProps = {
  /** Valeurs saisies */
  draft: MailDraft
  /** Appelé avec le brouillon modifié */
  onChange: (draft: MailDraft) => void
  /** Détermine si le serveur (hôte, port, chiffrement, compte, mot de passe) est imposé par l'environnement */
  serverLocked: boolean
  /** Détermine si l'expéditeur est imposé par l'environnement */
  senderLocked: boolean
  /** Détermine si un mot de passe est déjà enregistré */
  passwordSet: boolean
  /** Phrase sous le champ du mot de passe ; absente, celle de l'étape */
  passwordHint?: string
  /** Détermine si la saisie est désactivée */
  disabled?: boolean
  /** Champs signalés comme manquants */
  missing?: readonly (keyof MailDraft)[]
  /** Espace de noms et préfixe des textes : « setup.mail » ou « page.mail » */
  copy: 'setup.mail' | 'page.mail'
}

/** Textes que les deux écrans du courrier ont en commun */
export type MailCopyKey =
  | 'host'
  | 'port'
  | 'security'
  | 'user'
  | 'userHint'
  | 'password'
  | 'fromName'
  | 'fromNameHint'
  | 'fromAddress'
  | 'required'

/** Brouillon du courriel entrant ; le mot de passe n'est jamais prérempli */
export type InboundMailDraft = {
  /** Détermine si la relève est activée */
  enabled: boolean
  /** Serveur IMAP */
  host: string
  /** Port, tel que saisi */
  port: string
  /** Mode de chiffrement : TLS dès la connexion ou STARTTLS, jamais en clair */
  security: MailInSecurity
  /** Compte de la boîte */
  user: string
  /** Mot de passe saisi ; vide, celui qui est enregistré est gardé */
  password: string
  /** Dossier relevé */
  folder: string
  /** Adresse à laquelle on écrit, sans étiquette */
  address: string
  /** Identifiant que le serveur de courrier écrit dans `Authentication-Results` */
  authservId: string
  /** Intervalle de relève, en minutes, tel que saisi */
  intervalMinutes: string
  /** Sort d'un message traité */
  afterProcessing: MailInAfter
  /** Dossier où ranger les messages traités */
  processedFolder: string
}

/** Champs obligatoires du courriel entrant qu'un brouillon peut laisser vides ou faux */
export type InboundMailMissing =
  'host' | 'port' | 'user' | 'password' | 'address' | 'authservId' | 'interval'

/** Propriétés des champs du courriel entrant */
export type InboundMailFieldsProps = {
  /** Valeurs saisies */
  draft: InboundMailDraft
  /** Appelé avec le brouillon modifié */
  onChange: (draft: InboundMailDraft) => void
  /** Phrase sous le champ du mot de passe */
  passwordHint: string
  /** Détermine si la saisie est désactivée */
  disabled?: boolean
  /** Champs signalés comme manquants */
  missing?: readonly InboundMailMissing[]
}
