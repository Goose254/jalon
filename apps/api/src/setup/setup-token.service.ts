// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { generateToken, hashToken, isToken, safeEqual } from '../crypto/token.js'
import { SETUP_TOKEN_KEY, SettingRepo } from '../settings/setting.repo.js'
import { SetupStateService } from '../settings/setup-state.service.js'

/** Durée de validité d'un jeton d'installation. */
export const SETUP_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000

type StoredToken = { hash: string; expiresAt: string }

const isStored = (value: unknown): value is StoredToken =>
  typeof value === 'object' &&
  value !== null &&
  'hash' in value &&
  typeof value.hash === 'string' &&
  'expiresAt' in value &&
  typeof value.expiresAt === 'string'

/**
 * Le secret à usage unique de l'installation. Il naît dans l'API (la commande `setup:link`, ou le démarrage hors
 * production) et n'est affiché qu'à celui qui l'a demandé : en base seule son empreinte repose, rien n'en reste sur un
 * disque. Il vit 24 heures, un nouveau remplace l'ancien, et la fin de l'installation le brûle. La comparaison se fait
 * sur les empreintes, à temps constant.
 */
@Injectable()
export class SetupTokenService {
  constructor(
    private readonly repo: SettingRepo,
    private readonly state: SetupStateService,
  ) {}

  /** Un jeton neuf (l'ancien est invalidé), ou `null` quand l'installation est finie. */
  async issue(now: Date = new Date()): Promise<{ token: string; expiresAt: Date } | null> {
    if (!(await this.state.isOpen())) {
      return null
    }
    const token = generateToken()
    const expiresAt = new Date(now.getTime() + SETUP_TOKEN_LIFETIME_MS)
    await this.repo.apply(
      [
        {
          key: SETUP_TOKEN_KEY,
          value: { hash: hashToken(token), expiresAt: expiresAt.toISOString() },
        },
      ],
      null,
      now,
    )

    return { token, expiresAt }
  }

  /** Vrai quand le jeton présenté est celui d'une installation ouverte, non expiré. */
  async verify(presented: string, now: Date = new Date()): Promise<boolean> {
    if (!isToken(presented)) {
      return false
    }
    const stored = (await this.repo.find(SETUP_TOKEN_KEY))?.value
    if (!isStored(stored)) {
      return false
    }

    return safeEqual(hashToken(presented), stored.hash) && new Date(stored.expiresAt) > now
  }

  /** Vrai quand un jeton valable existe (sans le connaître). */
  async hasLive(now: Date = new Date()): Promise<boolean> {
    const stored = (await this.repo.find(SETUP_TOKEN_KEY))?.value

    return isStored(stored) && new Date(stored.expiresAt) > now
  }
}
