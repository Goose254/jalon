/** Adresse de l'image déposée d'un compte : la version de l'avatar la signe, une image changée prend une autre adresse. */
export const avatarImageUrl = (userId: string, version: number): string =>
  `/api/avatars/${encodeURIComponent(userId)}?v=${version}`
