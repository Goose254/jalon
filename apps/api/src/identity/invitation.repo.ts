// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  CreatedInvitation,
  CreatedReset,
  InvitationPurpose,
  InvitationRow,
  LinkedIdentity,
  NewInvitation,
  NewReset,
} from './invitation.types.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'
import { SettingRepo } from '../settings/setting.repo.js'

const SELECTION = {
  id: true,
  userId: true,
  email: true,
  purpose: true,
  grantsAdmin: true,
  tokenHash: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  user: { select: { status: true } },
} as const

type Selected = {
  id: string
  userId: string
  email: string
  purpose: 'invite' | 'reset' | 'guest'
  grantsAdmin: boolean
  tokenHash: string
  expiresAt: Date
  acceptedAt: Date | null
  revokedAt: Date | null
  user: { status: 'invited' | 'active' | 'deactivated' }
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

const toRow = ({ user, ...rest }: Selected): InvitationRow => ({ ...rest, userStatus: user.status })

@Injectable()
export class InvitationRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
    private readonly settings: SettingRepo,
  ) {}

  /**
   * Pose une invitation : crée le compte invité (ou réutilise celui qui l'est déjà, du même genre), révoque les
   * invitations ouvertes précédentes puis enregistre la nouvelle. Un compte actif ou désactivé, ou d'un autre genre,
   * n'est pas touché : une personne ne devient pas invitée, ni l'inverse.
   */
  createFor(input: NewInvitation): Promise<CreatedInvitation> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email: input.email } })
      if (existing !== null && (existing.status !== 'invited' || existing.kind !== input.kind)) {
        return { kind: 'user_exists' }
      }
      const user =
        existing ??
        (await tx.user.create({
          data: {
            email: input.email,
            displayName: input.displayName,
            language: input.language,
            kind: input.kind,
          },
        }))
      await tx.invitation.updateMany({
        where: { userId: user.id, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      const invitation = await tx.invitation.create({
        data: {
          userId: user.id,
          email: input.email,
          tokenHash: input.tokenHash,
          purpose: input.kind === 'guest' ? 'guest' : 'invite',
          grantsAdmin: input.kind === 'person' && input.grantsAdmin,
          invitedById: input.invitedById,
          expiresAt: input.expiresAt,
        },
      })

      return { kind: 'created', id: invitation.id, userId: user.id }
    })
  }

  /**
   * Pose un lien de réinitialisation pour un compte actif et révoque les liens ouverts précédents.
   * Un compte invité, désactivé ou inconnu n'est pas touché.
   */
  createReset(input: NewReset): Promise<CreatedReset> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { email: input.email } })
      if (user === null || user.kind === 'service_account') {
        return { kind: 'user_unknown' }
      }
      if (user.status !== 'active') {
        return { kind: 'user_not_active' }
      }
      await tx.invitation.updateMany({
        where: { userId: user.id, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      const invitation = await tx.invitation.create({
        data: {
          userId: user.id,
          email: input.email,
          tokenHash: input.tokenHash,
          purpose: 'reset',
          grantsAdmin: false,
          invitedById: input.invitedById,
          expiresAt: input.expiresAt,
        },
      })

      return { kind: 'created', id: invitation.id, userId: user.id }
    })
  }

  async findByTokenHash(tokenHash: string): Promise<InvitationRow | null> {
    const row = await this.prisma.invitation.findUnique({ where: { tokenHash }, select: SELECTION })

    return row === null ? null : toRow(row)
  }

  async findById(id: string): Promise<InvitationRow | null> {
    const row = await this.prisma.invitation.findUnique({ where: { id }, select: SELECTION })

    return row === null ? null : toRow(row)
  }

  /** L'invitation la plus récente encore ouverte pour cette adresse (en minuscules), ou `null`. */
  async findOpenByEmail(email: string, now: Date): Promise<InvitationRow | null> {
    const row = await this.prisma.invitation.findFirst({
      where: {
        email,
        purpose: 'invite',
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
        user: { status: 'invited' },
      },
      orderBy: { createdAt: 'desc' },
      select: SELECTION,
    })

    return row === null ? null : toRow(row)
  }

  /** Révoque une invitation encore ouverte ; faux si elle ne l'était plus. */
  async revoke(id: string): Promise<boolean> {
    const result = await this.prisma.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    })

    return result.count === 1
  }

  /**
   * Consomme l'invitation et active le compte d'un seul bloc, en lui accordant le rôle d'administrateur de
   * l'instance quand l'invitation le porte ; une réinitialisation consomme le lien et laisse le compte
   * actif tel quel. Faux, sans rien changer, quand l'invitation n'est plus ouverte
   * (déjà utilisée, révoquée, expirée) ou le compte n'a plus le statut attendu. Avec une identité, elle
   * est rattachée au compte dans le même bloc ; une identité déjà prise par un autre compte annule tout.
   */
  accept(
    invitationId: string,
    userId: string,
    purpose: InvitationPurpose,
    grantsAdmin: boolean,
    now: Date,
    identity?: LinkedIdentity,
  ): Promise<boolean> {
    return this.prisma
      .$transaction(async (tx) => {
        // Un compte invité ne se rattache jamais à une identité du fournisseur.
        if (identity !== undefined && purpose === 'guest') {
          throw new AcceptanceAbortedError()
        }
        const consumed = await tx.invitation.updateMany({
          where: { id: invitationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          data: { acceptedAt: now },
        })
        if (consumed.count !== 1) {
          return false
        }
        const activated =
          purpose === 'reset'
            ? await tx.user.updateMany({
                where: { id: userId, status: 'active' },
                data: { lastSignInAt: now },
              })
            : await tx.user.updateMany({
                where: { id: userId, status: 'invited' },
                data: { status: 'active', lastSignInAt: now },
              })
        if (activated.count !== 1) {
          // Annule la consommation : l'exception défait la transaction.
          throw new AcceptanceAbortedError()
        }
        if (purpose === 'invite' && grantsAdmin) {
          await this.authz.grantInstanceAdmin(tx, userId, null)
          // Le premier administrateur actif ferme l'installation, dans le même bloc : un second perd.
          if (!(await this.settings.claimSetupCompletion(tx, invitationId, now))) {
            throw new AcceptanceAbortedError()
          }
        }
        if (identity !== undefined) {
          await tx.externalIdentity.create({ data: { userId, ...identity } })
        }

        return true
      })
      .catch((error: unknown) => {
        if (error instanceof AcceptanceAbortedError || isUniqueViolation(error)) {
          return false
        }
        throw error
      })
  }
}

class AcceptanceAbortedError extends Error {}
