import {read, root, route} from './misterios.js'

// The profile link gets its own page counts, even when the referrer is missing.
// An invitation always goes back to the ordinary game, with no source in its URL.
const base = root + 'perfil/'
const screens = new Set(['', 'pistas/', 'veredicto/'])

export function entry(path, hash) {
  if (!path.startsWith(base)) return {state:read(path, hash), profile:false}
  const screen = path.slice(base.length)
  const parsed = screens.has(screen) ? read(root + screen, hash) : null
  const state = parsed && !parsed.theirs ? parsed : null
  return {state, profile:Boolean(state)}
}

export function nextScreen(profile, page, mine, theirs) {
  const target = route(page, mine, theirs)
  if (!profile || theirs || !['pistas', 'veredicto'].includes(page)) return target
  return base + target.slice(root.length)
}
