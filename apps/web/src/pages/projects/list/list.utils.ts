// -- Imports internes --
import type { Project } from '@/types/projects/projects.types'

const fold = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Détermine si le nom ou la clé du projet contient le texte cherché, sans casse ni accents. */
export const matchesSearch = (project: Project, search: string): boolean => {
  const needle: string = fold(search.trim())

  return needle === '' || fold(project.name).includes(needle) || fold(project.key).includes(needle)
}
