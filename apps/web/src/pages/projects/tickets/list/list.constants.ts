/** Largeur du tableau, en pixels, sous laquelle chaque colonne facultative est retirée : les points d'abord, la date en dernier. */
export const TICKET_COLUMN_HIDE_BELOW: Record<'points' | 'version' | 'updated', number> = {
  points: 1040,
  version: 960,
  updated: 860,
}
