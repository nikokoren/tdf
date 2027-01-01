// Runs with the scheduled import, at most once a day. Accounts come back with an
// empty history if they return later, so nobody has to do anything.
export async function upkeep(db,today){
  if(!await db.prepare('UPDATE upkeep SET day=?1 WHERE day<?1 RETURNING day').bind(today).first())return false
  const gone="(SELECT reader FROM accounts WHERE seen<date(?1,'-180 days'))"
  const run=(sql,...values)=>db.prepare(sql).bind(...values).run()
  // A code is valid for 28 days. Rehearsal codes count from the day they were shown.
  await run(`DELETE FROM links WHERE day<date(?1,'-35 days') AND digest NOT IN
    (SELECT digest FROM replay_links WHERE issued>=unixepoch()-2419200)`,today)
  await run('DELETE FROM links WHERE reader IN '+gone,today)
  await run('DELETE FROM progress WHERE reader IN '+gone,today)
  await run('DELETE FROM rotation_views WHERE slot<unixepoch()/900-8640')
  // Cascades to accounts and rotation_views. Installations with a key have no account row.
  await run('DELETE FROM installs WHERE reader IN '+gone,today)
  return true
}
