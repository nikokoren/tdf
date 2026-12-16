import {randomBytes, createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'

const origin = new URL(process.argv[2])
if (origin.protocol !== 'https:' && origin.hostname !== 'localhost') throw Error('Use HTTPS')
const token = () => randomBytes(32).toString('hex')
const hash = key => createHash('sha256').update(key).digest('hex')
const reader = token(), phone = token()
const save = (name, data) => writeFileSync(name,data,{flag:'wx',mode:0o600})
save('pair.local.sql', `INSERT INTO installs VALUES('${hash(reader)}','${hash(phone)}');
INSERT INTO defaults_by_reader VALUES('${hash(reader)}','live',3);`)
save('reader.local.txt', reader)
