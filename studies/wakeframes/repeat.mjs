import { cfg, record } from './render.mjs';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { endianness } from 'node:os';
const list = JSON.parse(readFileSync(new URL('./reset.json', import.meta.url)));
const seed = Number(process.argv[2]);
const key = list.find(([id]) => id === seed);
if (!key || endianness() !== 'LE') throw Error('Use a registered follow-up scene');
for (let t = 0; t < cfg.frames; t++) {
  const a = record(seed, key[1], t);
  for (let v of Object.values(a)) {
    if (!process.stdout.write(Buffer.from(v.buffer, v.byteOffset, v.byteLength)))
      await once(process.stdout, 'drain');
  }
}
