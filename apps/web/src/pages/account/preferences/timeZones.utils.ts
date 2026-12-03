/** Fuseaux IANA que le navigateur connaît, dans l'ordre alphabétique ; `current` y figure toujours, même hors liste. */
export const timeZoneNames = (current: string | null): string[] => {
  const known: string[] =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  const names: string[] = known.includes('UTC') ? known : ['UTC', ...known]

  return current === null || names.includes(current) ? names : [current, ...names]
}
