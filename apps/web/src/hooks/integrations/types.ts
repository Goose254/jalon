// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreatedApiToken,
  DeleteServiceAccountInput,
  NewGrantInput,
  NewServiceAccountInput,
  NewTokenInput,
  RemoveGrantInput,
  RevokeTokenInput,
  ServiceAccount,
  ServiceAccountGrant,
  UpdateServiceAccountInput,
} from '@/types/integrations/serviceAccounts.types'
import type {
  NewWebhookInput,
  RemovedDestination,
  ReplayDeliveryInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDestination,
  WebhookWithSecret,
} from '@/types/integrations/webhooks.types'

/** Mutations disponibles sur les comptes de service */
export type ServiceAccountMutations = {
  create: UseMutationResult<ServiceAccount, Error, NewServiceAccountInput>
  update: UseMutationResult<ServiceAccount, Error, UpdateServiceAccountInput>
  deactivate: UseMutationResult<ServiceAccount, Error, string>
  reactivate: UseMutationResult<ServiceAccount, Error, string>
  remove: UseMutationResult<void, Error, DeleteServiceAccountInput>
}

/** Mutations disponibles sur les accords d'un compte de service */
export type GrantMutations = {
  add: UseMutationResult<ServiceAccountGrant, Error, NewGrantInput>
  remove: UseMutationResult<void, Error, RemoveGrantInput>
}

/** Mutations disponibles sur les jetons d'un compte de service */
export type TokenMutations = {
  create: UseMutationResult<CreatedApiToken, Error, NewTokenInput>
  revoke: UseMutationResult<void, Error, RevokeTokenInput>
}

/** Mutations disponibles sur les destinations des webhooks */
export type DestinationMutations = {
  add: UseMutationResult<WebhookDestination, Error, string>
  remove: UseMutationResult<RemovedDestination, Error, string>
}

/** Mutations disponibles sur les webhooks d'un projet */
export type WebhookMutations = {
  create: UseMutationResult<WebhookWithSecret, Error, NewWebhookInput>
  update: UseMutationResult<Webhook, Error, UpdateWebhookInput>
  remove: UseMutationResult<void, Error, string>
  rotate: UseMutationResult<WebhookWithSecret, Error, string>
  test: UseMutationResult<void, Error, string>
  replay: UseMutationResult<void, Error, ReplayDeliveryInput>
}
