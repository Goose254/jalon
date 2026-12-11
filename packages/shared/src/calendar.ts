/*
 * Vocabulaire du calendrier des tickets : bornes d'une lecture et de son export. Une lecture couvre une période de
 * dates calendaires (sans heure ni fuseau), au plus `CALENDAR_RANGE_MAX_DAYS` jours, et sert au plus
 * `CALENDAR_ISSUE_MAX` tickets avec leur total.
 */

/** Plus longue période d'une lecture du calendrier, bornes comprises : un mois de six semaines y tient. */
export const CALENDAR_RANGE_MAX_DAYS = 62

/** Tickets servis au plus par une lecture ; le total dit combien la période en compte. */
export const CALENDAR_ISSUE_MAX = 500

/** Tickets sans échéance servis au plus à côté du calendrier ; le total dit combien il y en a. */
export const CALENDAR_UNDATED_MAX = 50
