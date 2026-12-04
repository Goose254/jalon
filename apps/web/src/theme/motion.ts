/** Classes utilitaires de mouvement (définies dans motion.css). */
export const MOTION_CLASS = {
  rise: 'jl-rise',
  fade: 'jl-fade',
  stagger: 'jl-stagger',
  slideIn: 'jl-slide-in',
  pop: 'jl-pop',
  dropIn: 'jl-drop-in',
  plant: 'jl-plant',
  fillY: 'jl-fill-y',
  draw: 'jl-draw',
  interactive: 'jl-interactive',
  press: 'jl-press',
} as const

/** Durée pendant laquelle la révélation du premier affichage reste active, en millisecondes. */
export const FIRST_REVEAL_MS: number = 1600

/** Durée pendant laquelle la navigation latérale glisse quand on la replie ou qu'on l'ouvre, en millisecondes. */
export const NAV_MOVE_MS: number = 300
