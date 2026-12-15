"""Generate D1 SQL locally. One complete agenda per day, with a staging table."""
import json
import sys
from pathlib import Path
from datetime import date, timedelta
from cycling import daily


def quote(text):
    return "'" + text.replace("'", "''") + "'"


def build(events, results):
    days = set()
    for event in events:
        start, end = map(date.fromisoformat, (event["start"], event["end"]))
        days.update(str(start + timedelta(days=i)) for i in range((end - start).days + 1))
    if not days:
        raise ValueError("Empty calendar")
    lines = ["DROP TABLE IF EXISTS incoming;", "CREATE TABLE incoming(day TEXT PRIMARY KEY, races TEXT NOT NULL);"]
    agenda = {}
    for day in sorted(days):
        rows = daily(events, day)["races"]
        agenda[day] = {row["id"] for row in rows}
        lines.append(f"INSERT INTO incoming VALUES('{day}',{quote(json.dumps(rows))});")
    for item in results:
        race, stage, day = item["race"], item["stage"], item["day"]
        if race not in agenda[day] or type(stage) != int or stage < 1:
            raise ValueError("Invalid result")
        values = [race, str(stage), day, item["winner"], item["standings"]]
        lines.append("INSERT OR REPLACE INTO results VALUES(" + ",".join(map(quote, values)) + ");")
    lines.extend(["INSERT OR REPLACE INTO agenda SELECT * FROM incoming;",
                  "DELETE FROM agenda WHERE day NOT IN (SELECT day FROM incoming);",
                  "DROP TABLE incoming;"])
    return "\n".join(lines)


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("results.local.json")
    snapshots = json.loads(source.read_text()) if len(sys.argv) > 1 or source.exists() else []
    print(build(json.loads(Path("calendar.json").read_text()), snapshots))
