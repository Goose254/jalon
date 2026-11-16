// -- Imports bibliothèques --
import { localStorageColorSchemeManager, type MantineColorSchemeManager } from '@mantine/core'

/** Clé de localStorage du choix de thème. */
export const COLOR_SCHEME_STORAGE_KEY: string = 'jalon-color-scheme'

/** Gestionnaire du choix de thème : Mantine lit et écrit localStorage derrière un try/catch (navigation privée, stockage bloqué). */
export const createColorSchemeManager = (): MantineColorSchemeManager =>
  localStorageColorSchemeManager({ key: COLOR_SCHEME_STORAGE_KEY })
