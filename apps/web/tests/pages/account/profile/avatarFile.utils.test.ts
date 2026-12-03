import { describe, expect, it } from 'vitest'

import { avatarFailureKey } from '@/pages/account/profile/avatarErrors.utils'
import { checkAvatarFile } from '@/pages/account/profile/avatarFile.utils'
import { ApiClientError } from '@/services/api/client'

describe('contrôle du fichier choisi', () => {
  it("accepte PNG, JPEG et WebP jusqu'à 2 Mo", () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(checkAvatarFile({ type, size: 2 * 1024 * 1024 })).toBeNull()
    }
  })

  it('refuse un autre type (SVG, GIF, texte) et un fichier trop lourd', () => {
    expect(checkAvatarFile({ type: 'image/svg+xml', size: 10 })).toBe('type')
    expect(checkAvatarFile({ type: 'image/gif', size: 10 })).toBe('type')
    expect(checkAvatarFile({ type: '', size: 10 })).toBe('type')
    expect(checkAvatarFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toBe('size')
  })
})

describe('texte du refus du serveur', () => {
  it('reprend le motif nommé, 413 pour un fichier trop gros, sinon un texte commun', () => {
    expect(avatarFailureKey(new ApiClientError(400, 'x', { reason: 'animated' }))).toBe('animated')
    expect(avatarFailureKey(new ApiClientError(400, 'x', { reason: 'inconnu' }))).toBe('unknown')
    expect(avatarFailureKey(new ApiClientError(413, 'x', null))).toBe('tooLarge')
    expect(avatarFailureKey(new Error('réseau'))).toBe('unknown')
    expect(avatarFailureKey(null)).toBe('unknown')
  })
})
