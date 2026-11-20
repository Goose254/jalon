// -- Imports internes --
import type { SealedPlace } from '../crypto/sealed-place.js'

/** Valeurs secrètes des réglages de l'instance ; la colonne reste nulle pour un réglage en clair. */
export const SETTINGS_SEALED_PLACES: readonly SealedPlace[] = [
  {
    id: 'settings.secret',
    table: 'instance_setting',
    column: 'sealed',
    idColumn: 'id',
    sealedBy: ['settings/settings.service.ts'],
  },
]
