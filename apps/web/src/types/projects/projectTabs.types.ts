/** Onglets de la barre d'un projet qui n'existent pas pour tout le monde */
export type ProjectTabAvailability = {
  /** Détermine si le projet a des rapports à montrer */
  reports: boolean
  /** Détermine si au moins une section des paramètres est ouverte à la personne */
  settings: boolean
}
