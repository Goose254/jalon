/* Pose la taille du texte et la densité gardées sur ce navigateur avant le premier affichage, pour éviter un saut. */
try {
  var stored = JSON.parse(window.localStorage.getItem('jalon-display') || '{}')
  if (typeof stored.text === 'number' && stored.text > 0 && stored.text < 3) {
    document.documentElement.style.setProperty('--jl-text-scale', String(stored.text))
  }
  if (typeof stored.space === 'number' && stored.space > 0 && stored.space < 3) {
    document.documentElement.style.setProperty('--jl-space-scale', String(stored.space))
  }
} catch (error) {
  // Stockage indisponible : les valeurs d'origine restent.
}
