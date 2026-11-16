// -- Imports bibliothèques --
import type { UseMutateFunction } from '@tanstack/react-query'

// -- Imports internes --
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Textes d'un échec d'appel, selon sa nature */
export type FailureMessages = {
  /** Refus du serveur (identifiants, code, mot de passe) */
  refused: string
  /** Trop de tentatives */
  throttled: string
  /** Tout autre échec */
  other: string
}

/** Rappels d'un second facteur de connexion */
export type SecondFactorMutationOptions = {
  /** Appelé quand le serveur accepte le facteur */
  onSuccess: () => void
  /** Appelé quand l'état en attente de la connexion a expiré */
  onExpired: () => void
  /** Appelé quand le facteur est refusé et que l'état en attente vit encore */
  onRefused?: () => void
}

/** Second facteur de connexion en cours d'envoi */
export type SecondFactorMutation<Value> = {
  /** Lance l'envoi */
  submit: UseMutateFunction<void, Error, Value>
  /** Détermine si l'envoi est en cours */
  isPending: boolean
  /** Nature du dernier échec, ou null */
  failure: AuthFailureKind | null
}
