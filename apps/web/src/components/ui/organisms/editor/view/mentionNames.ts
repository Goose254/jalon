// -- Imports bibliothèques --
import { createContext } from 'react'

/** Noms des personnes que la personne connectée voit, par identifiant de compte ; vide hors d'un affichage. */
export const MentionNamesContext = createContext<ReadonlyMap<string, string>>(new Map())
