// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, isLanguage } from '@jalon/shared'
import type { AvatarColor, DisplayPreferences } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  EmailApplied,
  ProfileChange,
  UserPreferences,
  UserProfile,
} from './user-profile.types.js'
import { avatarOf } from './user-ref.js'
import type { AvatarColumns } from './user-ref.js'
import { PrismaService } from '../database/prisma.service.js'

const PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
  firstName: true,
  lastName: true,
  preferredName: true,
  jobTitle: true,
  avatarColor: true,
  avatarKind: true,
  avatarPreset: true,
  avatarVersion: true,
  createdAt: true,
} as const

const PREFERENCES_SELECT = {
  timeZone: true,
  dateFormat: true,
  theme: true,
  startPage: true,
  projectEntryTab: true,
  fontScale: true,
  density: true,
  shortcutsEnabled: true,
  language: true,
} as const

type ProfileRow = Omit<UserProfile, 'avatarColor' | 'avatar'> & AvatarColumns

type PreferenceRow = {
  timeZone: string | null
  dateFormat: string | null
  theme: string | null
  startPage: string
  projectEntryTab: string
  fontScale: string | null
  density: string | null
  shortcutsEnabled: boolean | null
  language: string
}

// Les colonnes sont du texte : la validité des valeurs est tenue à l'écriture, par les schémas de `@jalon/shared`.
const toProfile = ({
  avatarKind,
  avatarPreset,
  avatarVersion,
  ...row
}: ProfileRow): UserProfile => ({
  ...row,
  avatarColor: row.avatarColor as AvatarColor | null,
  avatar: avatarOf({ avatarKind, avatarColor: row.avatarColor, avatarPreset, avatarVersion }),
})

const toPreferences = (row: PreferenceRow): UserPreferences => ({
  timeZone: row.timeZone,
  dateFormat: row.dateFormat as DisplayPreferences['dateFormat'],
  theme: row.theme as DisplayPreferences['theme'],
  startPage: row.startPage as DisplayPreferences['startPage'],
  projectEntryTab: row.projectEntryTab as DisplayPreferences['projectEntryTab'],
  fontScale: row.fontScale as DisplayPreferences['fontScale'],
  density: row.density as DisplayPreferences['density'],
  shortcutsEnabled: row.shortcutsEnabled,
  language: isLanguage(row.language) ? row.language : DEFAULT_LANGUAGE,
})

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Profil et préférences d'une personne : seules les personnes se lisent ici, jamais un compte de service. */
@Injectable()
export class UserProfileRepo {
  constructor(private readonly prisma: PrismaService) {}

  async findProfile(id: string): Promise<UserProfile | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, kind: 'person' },
      select: PROFILE_SELECT,
    })

    return row === null ? null : toProfile(row)
  }

  async updateProfile(id: string, change: ProfileChange): Promise<UserProfile | null> {
    const result = await this.prisma.user.updateManyAndReturn({
      where: { id, kind: 'person' },
      data: change,
      select: PROFILE_SELECT,
    })
    const [row] = result

    return row === undefined ? null : toProfile(row)
  }

  async findPreferences(id: string): Promise<UserPreferences | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, kind: 'person' },
      select: PREFERENCES_SELECT,
    })

    return row === null ? null : toPreferences(row)
  }

  async updatePreferences(
    id: string,
    change: Partial<UserPreferences>,
  ): Promise<UserPreferences | null> {
    const result = await this.prisma.user.updateManyAndReturn({
      where: { id, kind: 'person' },
      data: change,
      select: PREFERENCES_SELECT,
    })
    const [row] = result

    return row === undefined ? null : toPreferences(row)
  }

  /** Noms des rôles d'instance du compte, accordés à lui ou à l'un de ses groupes. */
  async instanceRoleNames(id: string): Promise<string[]> {
    const memberships = await this.prisma.groupMember.findMany({
      where: { userId: id },
      select: { groupId: true },
    })
    const bindings = await this.prisma.roleBinding.findMany({
      where: {
        scopeType: 'instance',
        OR: [
          { principalType: 'user', principalId: id },
          { principalType: 'group', principalId: { in: memberships.map((row) => row.groupId) } },
        ],
      },
      select: { role: { select: { name: true } } },
    })

    return [...new Set(bindings.map((binding) => binding.role.name))].sort()
  }

  /** Vrai quand l'adresse (en minuscules) appartient à un compte, quel qu'il soit. */
  async emailExists(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0
  }

  /** Pose la nouvelle adresse ; la contrainte d'unicité tranche si un autre compte l'a prise entre-temps. */
  async applyEmail(id: string, email: string): Promise<EmailApplied> {
    try {
      const result = await this.prisma.user.updateMany({
        where: { id, kind: 'person' },
        data: { email },
      })

      return result.count === 0 ? 'not_found' : 'changed'
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'taken'
      }
      throw error
    }
  }
}
