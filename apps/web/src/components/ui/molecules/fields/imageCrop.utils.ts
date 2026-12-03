/** Rectangle carré de l'image d'origine, en pixels de cette image */
export type CropRect = {
  x: number
  y: number
  size: number
}

/** Zoom maximal : quatre fois le cadrage qui remplit le carré. */
export const CROP_MAX_ZOOM: number = 4

/** Échelle qui fait remplir le carré de côté `view` par le plus petit côté de l'image. */
export const coverScale = (width: number, height: number, view: number): number =>
  view / Math.min(width, height)

/** Ramène un décalage (centre de l'image par rapport au centre du carré) pour que l'image couvre toujours le carré. */
export const clampOffset = (
  offset: number,
  imageSide: number,
  view: number,
  scale: number,
): number => {
  const slack: number = Math.max(0, (imageSide * scale - view) / 2)

  return Math.min(slack, Math.max(-slack, offset))
}

/** La partie de l'image que le carré montre, pour un zoom et un décalage donnés. */
export const cropRect = (
  width: number,
  height: number,
  view: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): CropRect => {
  const scale: number = coverScale(width, height, view) * zoom

  return {
    x: width / 2 - (view / 2 + offsetX) / scale,
    y: height / 2 - (view / 2 + offsetY) / scale,
    size: view / scale,
  }
}
