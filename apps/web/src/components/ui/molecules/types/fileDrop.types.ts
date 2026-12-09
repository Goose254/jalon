/** Propriétés de la zone de dépôt de fichiers */
export type FileDropZoneProps = {
  /** Nom du champ de fichiers, lu par les lecteurs d'écran */
  label: string
  /** Texte de la zone : ce qu'on y dépose et comment ouvrir le sélecteur */
  hint: string
  /** Types acceptés par le sélecteur du système (`.md,.txt`) ; un dépôt n'est pas filtré */
  accept?: string
  /** Détermine si plusieurs fichiers peuvent être choisis à la fois */
  multiple?: boolean
  /** Détermine si la zone est inactive : ni sélecteur, ni dépôt */
  disabled?: boolean
  /** Appelé avec les fichiers choisis ou déposés */
  onFiles: (files: File[]) => void
}
