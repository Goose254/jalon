/*
 * Réponses d'erreur du lien GitLab : un code stable (`reason`) et un texte fixe, jamais le message de GitLab. Les
 * refus de validation sont des 400, les conflits d'état des 409 (voir `authz/conflict.ts`), les échecs de GitLab des 502.
 */

// -- Imports bibliothèques --
import { BadGatewayException, BadRequestException } from '@nestjs/common'

// -- Imports internes --
import { GitlabRequestError, GitlabShapeError } from './client/gitlab-errors.js'
import type { GitlabFailure } from './client/gitlab-errors.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import type { ConflictReason } from '../authz/conflict.js'

const BAD_REQUESTS = {
  address_invalid: "L'adresse doit être celle d'une instance GitLab en http ou https.",
  address_https_required: "L'adresse doit être en https.",
  address_private_network: "Cette adresse est sur un réseau interne, que l'instance refuse.",
  token_scope_missing: "Le jeton n'a pas la portée api.",
} as const

const BAD_GATEWAYS = {
  gitlab_unreachable: "GitLab n'est pas joignable.",
  gitlab_token_rejected: 'GitLab a refusé le jeton.',
  gitlab_forbidden: "Le jeton n'a pas les droits nécessaires dans GitLab.",
  gitlab_error: 'GitLab a refusé la demande.',
  gitlab_unexpected: "La réponse de GitLab n'a pas la forme attendue.",
} as const

export type BadRequestReason = keyof typeof BAD_REQUESTS
export type BadGatewayReason = keyof typeof BAD_GATEWAYS

export const gitlabBadRequest = (reason: BadRequestReason): BadRequestException =>
  new BadRequestException({ statusCode: 400, message: BAD_REQUESTS[reason], reason })

export const gitlabBadGateway = (reason: BadGatewayReason): BadGatewayException =>
  new BadGatewayException({ statusCode: 502, message: BAD_GATEWAYS[reason], reason })

const DEFAULT_REASON: Record<GitlabFailure, BadGatewayReason> = {
  unreachable: 'gitlab_unreachable',
  server_error: 'gitlab_unreachable',
  rate_limited: 'gitlab_unreachable',
  unsafe: 'gitlab_unreachable',
  unauthorized: 'gitlab_token_rejected',
  forbidden: 'gitlab_forbidden',
  not_found: 'gitlab_error',
  conflict: 'gitlab_error',
  rejected: 'gitlab_error',
}

/**
 * La réponse HTTP d'un échec de GitLab. `overrides` dit, pour certaines familles, le conflit 409 que l'action en tire ;
 * les autres deviennent un 502. Toute erreur qui ne vient pas de GitLab est rendue telle quelle.
 */
export const fromGitlab = (
  error: unknown,
  overrides: Partial<Record<GitlabFailure, ConflictReason>> = {},
): Error => {
  if (error instanceof GitlabShapeError) {
    return gitlabBadGateway('gitlab_unexpected')
  }
  if (!(error instanceof GitlabRequestError)) {
    return error instanceof Error ? error : new Error('Erreur inattendue.')
  }
  const reason = overrides[error.failure]

  return reason === undefined ? gitlabBadGateway(DEFAULT_REASON[error.failure]) : conflict(reason)
}

/** Lève la réponse HTTP d'un échec de GitLab (voir `fromGitlab`). */
export const rethrowGitlab = (
  error: unknown,
  overrides: Partial<Record<GitlabFailure, ConflictReason>> = {},
): never => {
  throw fromGitlab(error, overrides)
}

/**
 * La réponse HTTP d'un refus à la création d'un webhook. Chaque refus a son motif : droits insuffisants, adresse refusée
 * par GitLab (avec la classe du refus et l'origine que l'application a proposée, jamais le texte de GitLab), projet
 * disparu. Le reste devient un 502 comme ailleurs.
 */
export const fromHookCreation = (error: unknown, origin: string): Error => {
  if (error instanceof GitlabRequestError) {
    if (error.failure === 'forbidden' || error.failure === 'unauthorized') {
      return conflict('hook_forbidden')
    }
    if (error.failure === 'rejected' && error.hookRejection !== undefined) {
      return conflictWith('hook_url_rejected', { origin, cause: error.hookRejection })
    }
  }

  return fromGitlab(error, { not_found: 'gitlab_project_not_found' })
}
