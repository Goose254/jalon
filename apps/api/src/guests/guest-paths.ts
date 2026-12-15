/** Adresses de l'espace invité dans l'interface : elles mènent à la connexion, jamais à un contenu sans session. */
export const GUEST_WEB_ROOT = '/espace-invite'

export const guestTicketPath = (shareId: string): string => `${GUEST_WEB_ROOT}/tickets/${shareId}`

export const guestPagePath = (shareId: string): string => `${GUEST_WEB_ROOT}/pages/${shareId}`
