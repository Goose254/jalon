// -- Imports bibliothèques --
import { Inject, Injectable, Optional } from '@nestjs/common'

// -- Imports internes --
import type { ConnectionRecord } from './connection.types.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { SecretBoxService } from '../../crypto/secret-box.service.js'
import type { AddressPolicy } from '../client/address-policy.js'
import { GitlabClient } from '../client/gitlab-client.js'
import { policyOf } from '../client/gitlab-policy.js'
import { GitlabRequester } from '../client/gitlab-request.js'
import type { GitlabRequesterOptions } from '../client/gitlab-request.js'

/** Réglages de transport que les tests remplacent (cadence, délai) ; absents en production. */
export const GITLAB_REQUESTER_OPTIONS = Symbol('GITLAB_REQUESTER_OPTIONS')

export type RequesterTuning = Pick<
  GitlabRequesterOptions,
  'requestsPerSecond' | 'timeoutMs' | 'sleep' | 'now'
>

/** Fabrique des clients GitLab : une connexion donne un client qui ne parle qu'à elle, avec son jeton déchiffré. */
@Injectable()
export class GitlabClients {
  constructor(
    private readonly secrets: SecretBoxService,
    @Inject(APP_CONFIG) private readonly config: Env,
    @Optional() @Inject(GITLAB_REQUESTER_OPTIONS) private readonly tuning: RequesterTuning = {},
  ) {}

  get policy(): AddressPolicy {
    return policyOf(this.config)
  }

  forToken(baseUrl: string, token: string): GitlabClient {
    return new GitlabClient(
      new GitlabRequester({ ...this.tuning, baseUrl, token, policy: this.policy }),
    )
  }

  forConnection(connection: Pick<ConnectionRecord, 'baseUrl' | 'tokenSealed'>): GitlabClient {
    return this.forToken(connection.baseUrl, this.secrets.open(connection.tokenSealed))
  }
}
