// Answers that are the same for every display with the same settings: season
// labels, the next race day, the World Cup season. Never store anything here that
// depends on a reader. Triggers in schema.sql empty the table and raise the
// revision whenever the calendar or a result changes, so nothing goes stale.
export async function memo(db,key,make){
  const hit=await db.prepare('SELECT value FROM memo WHERE key=?').bind(key).first()
  if(hit)return JSON.parse(hit.value)
  const {revision}=await db.prepare('SELECT revision FROM memo_state WHERE id=1').bind().first()
  const value=await make()??null
  // An import can land while the answer is being worked out. Then keep nothing.
  await db.prepare(`INSERT OR IGNORE INTO memo SELECT ?1,?2
    WHERE (SELECT revision FROM memo_state WHERE id=1)=?3`).bind(key,JSON.stringify(value),revision).run()
  return value
}
