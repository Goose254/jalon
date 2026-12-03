// -- Imports bibliothèques --
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
} from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/fields/ImageCropper.module.css'
import {
  CROP_MAX_ZOOM,
  clampOffset,
  coverScale,
  cropRect,
} from '@/components/ui/molecules/fields/imageCrop.utils'
import type { CropDrag, ImageCropperProps } from '@/components/ui/molecules/types/cropper.types'

/** Pas d'un déplacement au clavier, en pixels du carré. */
const KEY_STEP: number = 8

/**
 * Cadrage carré d'une image : le carré montre une partie de l'image, qu'on déplace à la souris, au doigt ou aux flèches
 * et qu'on agrandit avec le réglage de zoom (ou + et -). Il rend la partie montrée, en pixels de l'image d'origine ; le
 * dessin sur le canvas se fait ailleurs. L'image couvre toujours le carré : aucun bord vide n'est cadrable.
 */
export const ImageCropper = ({
  src,
  width,
  height,
  label,
  zoomLabel,
  hint,
  onChange,
}: ImageCropperProps): ReactElement => {
  const zoomId: string = useId()
  const hintId: string = useId()
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<CropDrag | null>(null)
  const [view, setView] = useState<number>(256)
  const [zoom, setZoom] = useState<number>(1)
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const scale: number = coverScale(width, height, view) * zoom

  useLayoutEffect((): (() => void) => {
    const measure = (): void => setView(frame.current?.clientWidth || 256)
    measure()
    window.addEventListener('resize', measure)

    return (): void => window.removeEventListener('resize', measure)
  }, [])

  const place = useCallback(
    (x: number, y: number, nextZoom: number): void => {
      const nextScale: number = coverScale(width, height, view) * nextZoom
      setOffset({
        x: clampOffset(x, width, view, nextScale),
        y: clampOffset(y, height, view, nextScale),
      })
    },
    [width, height, view],
  )

  useEffect((): void => {
    onChange(cropRect(width, height, view, zoom, offset.x, offset.y))
  }, [width, height, view, zoom, offset, onChange])

  const move = (dx: number, dy: number): void => place(offset.x + dx, offset.y + dy, zoom)

  const changeZoom = (next: number): void => {
    const value: number = Math.min(CROP_MAX_ZOOM, Math.max(1, next))
    setZoom(value)
    place(offset.x, offset.y, value)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    }
    const step: [number, number] | undefined = steps[event.key]
    if (step !== undefined) {
      event.preventDefault()
      move(step[0], step[1])
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      changeZoom(zoom + 0.1)
    } else if (event.key === '-') {
      event.preventDefault()
      changeZoom(zoom - 0.1)
    }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current: CropDrag | null = drag.current
    if (current === null || current.pointer !== event.pointerId) {
      return
    }
    drag.current = { ...current, x: event.clientX, y: event.clientY }
    move(event.clientX - current.x, event.clientY - current.y)
  }

  const endCropDrag = (): void => {
    drag.current = null
  }

  return (
    <Box className={classes['root']}>
      <Box
        ref={frame}
        className={classes['frame']}
        role="application"
        tabIndex={0}
        aria-label={label}
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endCropDrag}
        onPointerCancel={endCropDrag}
      >
        <img
          className={classes['image']}
          src={src}
          alt=""
          draggable={false}
          style={{
            width: width * scale,
            height: height * scale,
            transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
          }}
        />
      </Box>
      <p
        id={hintId}
        className={classes['hint']}
      >
        {hint}
      </p>
      <label
        htmlFor={zoomId}
        className={classes['zoomLabel']}
      >
        {zoomLabel}
      </label>
      <input
        id={zoomId}
        className={classes['zoom']}
        type="range"
        min={1}
        max={CROP_MAX_ZOOM}
        step={0.05}
        value={zoom}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          changeZoom(Number(event.currentTarget.value))
        }
      />
    </Box>
  )
}
