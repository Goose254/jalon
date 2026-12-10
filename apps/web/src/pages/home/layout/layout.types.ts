// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { Announcements, DragEndEvent, SensorDescriptor, SensorOptions } from '@dnd-kit/core'
import type { HomeBlockRef, HomeLayout } from '@jalon/shared'

// -- Imports internes --
import type { Home } from '@/types/overview/home.types'

export type MoveDirection = 'up' | 'down'

/** Place d'un bloc : sa colonne, son rang et le nombre de blocs de la colonne. */
export type BlockPosition = { column: 0 | 1; index: number; count: number }

/** Contrôle d'un bloc qui garde le focus après un déplacement ; le cadre du bloc le reçoit quand il est inactif. */
export type FocusControl = 'up' | 'down' | 'other' | 'frame'

/** Demande de focus après un déplacement : `nonce` change à chaque demande. */
export type FocusRequest = { key: string; control: FocusControl; nonce: number }

/** Le mode « Personnaliser » de l'accueil : un brouillon de la disposition, enregistré ou abandonné d'un coup. */
export type HomeCustomise = {
  editing: boolean
  /** Disposition affichée : le brouillon en mode personnaliser, sinon celle servie. */
  layout: HomeLayout
  saving: boolean
  failed: boolean
  /** Dernier déplacement, lu par la région annoncée. */
  announcement: string
  focus: FocusRequest | null
  start: () => void
  cancel: () => void
  save: () => void
  reset: () => void
  move: (key: string, direction: MoveDirection) => void
  toOtherColumn: (key: string) => void
  /** Pose un bloc dans une colonne avant le bloc de ce rang : le dépôt d'un glisser-déposer. */
  place: (key: string, column: 0 | 1, index: number) => void
  hide: (key: string) => void
  /** Ajoute un bloc ; `name` nomme un filtre que le serveur n'a pas encore servi. */
  add: (ref: HomeBlockRef, name: string) => void
  /** Nom d'un bloc, pour son cadre et les annonces. */
  nameOf: (ref: HomeBlockRef) => string
}

export type HomeBoardProps = {
  home: Home
  customise: HomeCustomise
  stacked: boolean
  /** Vrai pendant le mode « Personnaliser » ou une relecture : un bloc sans contenu l'attend. */
  pending: boolean
}

export type BlockFrameProps = {
  blockKey: string
  /** Nom du bloc dans les libellés des contrôles. */
  name: string
  layout: HomeLayout
  stacked: boolean
  focus: FocusRequest | null
  onMove: (direction: MoveDirection) => void
  onOtherColumn: () => void
  onHide: () => void
  children: ReactNode
}

export type HomeBlockProps = {
  blockRef: HomeBlockRef
  home: Home
  /** Nom d'un filtre que le serveur n'a pas encore servi. */
  filterName: string
  /** Vrai en mode « Personnaliser » : un bloc sans contenu attend l'enregistrement. */
  pending: boolean
}

export type CustomiseBarProps = { customise: HomeCustomise }

export type AddBlockMenuProps = {
  layout: HomeLayout
  onAdd: (ref: HomeBlockRef, name: string) => void
}

export type BoardColumnProps = {
  column: 0 | 1
  /** Vrai en mode « Personnaliser » : la colonne reçoit les blocs déposés. */
  droppable: boolean
  children: ReactNode
}

/** Le glisser-déposer des blocs : capteurs, dépôt et annonces de `DndContext`. */
export type HomeDnd = {
  sensors: SensorDescriptor<SensorOptions>[]
  onDragEnd: (event: DragEndEvent) => void
  announcements: Announcements
}
