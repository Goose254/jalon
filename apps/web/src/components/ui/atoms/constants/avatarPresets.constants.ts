// -- Imports bibliothèques --
import type { AvatarPreset } from '@jalon/shared'

// -- Imports internes --
import type { PresetDefinition } from '@/components/ui/atoms/types/avatar.types'

/**
 * Les images intégrées : des formes abstraites dessinées pour l'application, dans un repère de 64 sur 64 qui un disque
 * rogne. Chaque forme prend une teinte du dessin (1 à 3) ou le fond (0, une découpe) : les teintes viennent de la
 * palette du thème, donc suivent le thème clair et le thème sombre.
 */
export const PRESET_DEFINITIONS: Record<AvatarPreset, PresetDefinition> = {
  orbit: {
    ground: 'info',
    shapes: [
      {
        d: 'M32 10a22 22 0 1 0 0 44a22 22 0 1 0 0-44zm0 5a17 17 0 1 1 0 34a17 17 0 1 1 0-34z',
        tone: 1,
      },
      { d: 'M32 22a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', tone: 2 },
      { d: 'M50 14a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', tone: 3 },
    ],
  },
  prism: {
    ground: 'accent',
    shapes: [
      { d: 'M32 10L54 50H10z', tone: 1 },
      { d: 'M32 10L54 50H32z', tone: 3, opacity: 0.35 },
      { d: 'M32 26L43 46H21z', tone: 0 },
    ],
  },
  wave: {
    ground: 'ok',
    shapes: [
      { d: 'M44 14a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', tone: 3 },
      { d: 'M0 38Q16 26 32 38T64 38V64H0z', tone: 1 },
      { d: 'M0 48Q16 36 32 48T64 48V64H0z', tone: 2, opacity: 0.7 },
    ],
  },
  peak: {
    ground: 'neutral',
    shapes: [
      { d: 'M46 12a5 5 0 1 0 0 10a5 5 0 1 0 0-10z', tone: 2 },
      { d: 'M4 52L24 20L38 42L46 30L60 52z', tone: 1 },
      { d: 'M24 20L30 30L24 28L18 30z', tone: 0 },
    ],
  },
  leaf: {
    ground: 'ok',
    shapes: [
      { d: 'M12 52C12 26 28 12 54 10C54 36 40 52 12 52z', tone: 1 },
      { d: 'M16 48L44 20L46 22L18 50z', tone: 0 },
    ],
  },
  spark: {
    ground: 'warn',
    shapes: [
      { d: 'M32 8L38 26L56 32L38 38L32 56L26 38L8 32L26 26z', tone: 2 },
      { d: 'M50 10L52 16L58 18L52 20L50 26L48 20L42 18L48 16z', tone: 3 },
    ],
  },
  bloom: {
    ground: 'danger',
    shapes: [
      { d: 'M32 10a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', tone: 1, opacity: 0.85 },
      { d: 'M44 22a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', tone: 1, opacity: 0.85 },
      { d: 'M32 34a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', tone: 1, opacity: 0.85 },
      { d: 'M20 22a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', tone: 1, opacity: 0.85 },
      { d: 'M32 25a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', tone: 2 },
    ],
  },
  tide: {
    ground: 'info',
    shapes: [
      { d: 'M10 16h30a4 4 0 0 1 0 8H10a4 4 0 0 1 0-8z', tone: 1 },
      { d: 'M24 30h30a4 4 0 0 1 0 8H24a4 4 0 0 1 0-8z', tone: 2 },
      { d: 'M10 44h22a4 4 0 0 1 0 8H10a4 4 0 0 1 0-8z', tone: 3 },
    ],
  },
  arch: {
    ground: 'accent',
    shapes: [
      { d: 'M14 54V32a18 18 0 0 1 36 0V54z', tone: 1 },
      { d: 'M24 54V33a8 8 0 0 1 16 0V54z', tone: 0 },
      { d: 'M8 54H56V58H8z', tone: 2 },
    ],
  },
  dune: {
    ground: 'warn',
    shapes: [
      { d: 'M46 14a6 6 0 1 0 0 12a6 6 0 1 0 0-12z', tone: 3 },
      { d: 'M0 44Q18 28 34 42T64 38V64H0z', tone: 1 },
      { d: 'M0 54Q20 42 40 52T64 50V64H0z', tone: 2, opacity: 0.8 },
    ],
  },
  ember: {
    ground: 'danger',
    shapes: [
      { d: 'M32 8C42 20 50 28 50 40a18 18 0 0 1-36 0C14 28 24 22 32 8z', tone: 1 },
      { d: 'M32 30C37 36 40 40 40 45a8 8 0 0 1-16 0C24 40 28 36 32 30z', tone: 2 },
    ],
  },
  grove: {
    ground: 'ok',
    shapes: [
      { d: 'M18 34h4v14h-4z', tone: 3 },
      { d: 'M42 42h4v8h-4z', tone: 3 },
      { d: 'M20 12L33 36H7z', tone: 1 },
      { d: 'M44 20L57 44H31z', tone: 2 },
    ],
  },
  haze: {
    ground: 'neutral',
    shapes: [
      { d: 'M8 42a24 24 0 0 1 48 0z', tone: 1, opacity: 0.5 },
      { d: 'M16 42a16 16 0 0 1 32 0z', tone: 2, opacity: 0.8 },
      { d: 'M24 42a8 8 0 0 1 16 0z', tone: 3 },
      { d: 'M8 46H56V50H8z', tone: 1, opacity: 0.5 },
    ],
  },
  kite: {
    ground: 'info',
    shapes: [
      { d: 'M32 8L50 30L32 56L14 30z', tone: 1 },
      { d: 'M32 8L32 56L14 30z', tone: 3, opacity: 0.4 },
      { d: 'M32 26a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', tone: 2 },
    ],
  },
  mosaic: {
    ground: 'accent',
    shapes: [
      { d: 'M10 10h20v20H10z', tone: 1 },
      { d: 'M34 10h20v20H34z', tone: 2 },
      { d: 'M10 34h20v20H10z', tone: 3 },
      { d: 'M34 34h20v20H34z', tone: 1, opacity: 0.5 },
    ],
  },
  pebble: {
    ground: 'neutral',
    shapes: [
      { d: 'M10 32a14 10 0 1 0 28 0a14 10 0 1 0-28 0z', tone: 1 },
      { d: 'M30 42a15 11 0 1 0 30 0a15 11 0 1 0-30 0z', tone: 2 },
      { d: 'M20 20a8 6 0 1 0 16 0a8 6 0 1 0-16 0z', tone: 3 },
    ],
  },
}
