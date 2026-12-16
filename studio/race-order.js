// Public schedule only. The Worker and both offline boards use the same order.
const majorRoadRaces = new Set([
  'tour de france', 'tour de france femmes', 'giro d italia', 'giro d italia women',
  'vuelta a espana', 'vuelta espana femenina', 'la vuelta femenina',
  'milano sanremo', 'milano sanremo donne', 'ronde van vlaanderen', 'tour of flanders',
  'paris roubaix', 'paris roubaix femmes', 'liege bastogne liege', 'il lombardia'
])

function calendarTier(race) {
  if (race.rest_day) return 3
  const title = (race.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (race.classification === 'CM' || /^(uci )?world championships\b/.test(title)
      || (race.discipline === 'road' && majorRoadRaces.has(title))) return 0
  if (/^[12]\.(UWT|WWT)$/.test(race.classification) || race.classification === 'CDM') return 1
  return 2
}

function startInstant(race) {
  const ms = Date.parse(race.start_utc)
  return Number.isFinite(ms) ? ms : Infinity
}

export function orderRaces(races) {
  return [...races].sort((a,b) => calendarTier(a) - calendarTier(b)
    || startInstant(a) - startInstant(b)
    || (a.name || '').localeCompare(b.name || '', 'en'))
}

// Only a unique leader gets the larger panel. An explicit override is scoped
// to the already-filtered races. Ties keep equal space even with different starts.
export function featuredRace(ordered, preference) {
  if (ordered.length < 2 || preference === 'equal') return null
  const manual = ordered.find(r => r.id === preference)
  if (manual) return manual
  return calendarTier(ordered[0]) < calendarTier(ordered[1]) ? ordered[0] : null
}

// Never pass tomorrow's result, rider names, reveal state or QR with a preview.
export function scheduleSummary(day, race) {
  const {name, category, classification, start_local, start_utc, start_day} = race
  return {day, name, category, classification, start_local, start_utc, start_day}
}
