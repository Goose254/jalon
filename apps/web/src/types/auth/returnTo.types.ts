/** Adresse quittée : le chemin, la requête et l'ancre, comme les donnent `window.location` ou le routeur */
export type ReturnToLocation = {
  pathname: string
  search: string
  hash: string
}

/** Adresse retenue dans le stockage de l'onglet */
export type ReturnToEntry = {
  /** Chemin de l'application, déjà vérifié */
  path: string
  /** Compte qui occupait la page ; null quand personne n'était connu, comme pour un lien ouvert sans session */
  userId: string | null
  /** Moment de l'écriture, en millisecondes depuis l'époque Unix */
  at: number
}
