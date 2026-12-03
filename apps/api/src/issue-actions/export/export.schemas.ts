// -- Imports bibliothèques --
import { ISSUE_EXPORT_FORMATS } from '@jalon/shared'
import { z } from 'zod'

export const exportFormat = z.enum(ISSUE_EXPORT_FORMATS).default('csv')

/** Paramètres de l'export étrangers au filtre de la liste. */
export const EXPORT_OWN_PARAMS = ['format', 'cursor', 'limit']
