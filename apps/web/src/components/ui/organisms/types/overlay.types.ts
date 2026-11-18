// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Propriétés du panneau latéral */
export type SidePanelProps = {
  /** Détermine si le panneau est ouvert */
  opened: boolean
  /** Appelé à la fermeture : Échap, clic sur le fond ou bouton de fermeture */
  onClose: () => void
  /** Titre du panneau ; il nomme le panneau pour les lecteurs d'écran */
  title: string
  /** En-tête personnalisé affiché à la place du titre (avatar, nom, statut) */
  header?: ReactNode
  /** Contenu du panneau */
  children: ReactNode
}

/** Propriétés de la boîte de dialogue de confirmation */
export type ConfirmDialogProps = {
  /** Détermine si la boîte est ouverte */
  opened: boolean
  /** Titre de la boîte */
  title: string
  /** Libellé du bouton de confirmation */
  confirmLabel: string
  /** Appelé quand la personne confirme */
  onConfirm: () => void
  /** Appelé quand la personne annule : bouton, Échap ou clic sur le fond */
  onCancel: () => void
  /** Ton : `danger` annonce une action destructive (bouton plein cramoisi, focus sur Annuler) */
  tone?: 'default' | 'danger'
  /** Libellé du bouton d'annulation */
  cancelLabel?: string
  /** Détermine si la confirmation est en cours */
  loading?: boolean
  /** Détermine si le bouton de confirmation est masqué : seul reste le bouton d'annulation (« Fermer ») */
  hideConfirm?: boolean
  /** Détermine si le bouton de confirmation est inactif */
  confirmDisabled?: boolean
  /** Faux pour une boîte qu'on ne quitte que par la confirmation : ni Échap, ni clic sur le fond, ni Annuler */
  dismissible?: boolean
  /** Détermine si la boîte est large (formulaire long, éditeur de texte) */
  wide?: boolean
  /** Contenu de la boîte, sous le titre */
  children?: ReactNode
}
