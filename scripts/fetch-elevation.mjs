// Downloads a real elevation grid for Kopishche / Novaya Borovaya from the OpenTopoData public API
// (dataset: SRTM 90m, https://www.opentopodata.org/datasets/srtm/), cached in research/elevation.json.
// Used by scripts/build-data.mjs to build the in-game terrain heightfield.
import fs from 'fs';
import path from 'path';

const OUT = path.join(process.cwd(), 'research', 'elevation.json');
const BOUNDS = { south: 53.932, north: 53.984, west: 27.620, east: 27.710 };
const NX = 61, NY = 53; // ~100 m grid covering the playable area + a ~500 m margin
const MAX_PER_REQ = 100;
const DATASET = 'srtm90m';

async function fetchBatch(locs) {
  const url = `https://api.opentopodata.org/v1/${DATASET}?locations=${locs.map(([lat, lon]) => lat.toFixed(5) + ',' + lon.toFixed(5)).join('|')}`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'kopische-game-research/1.0' } });
      if (r.status === 429) { console.log('  rate limit, waiting 10s...'); await new Promise(res => setTimeout(res, 10000)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
      const j = await r.json();
      if (j.status !== 'OK' || !Array.isArray(j.results) || j.results.length !== locs.length) throw new Error('bad payload: ' + JSON.stringify(j).slice(0, 160));
      return j.results.map(x => x.elevation == null ? NaN : x.elevation);
    } catch (e) { console.log('  retry', attempt, e.message); await new Promise(res => setTimeout(res, 1200 * attempt)); }
  }
  throw new Error('Failed to fetch elevation batch');
}

if (process.argv.includes('--use-cache') && fs.existsSync(OUT)) {
  const old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (old.nx === NX && old.ny === NY && old.bounds?.south === BOUNDS.south && old.bounds?.east === BOUNDS.east) { console.log('cached', OUT); process.exit(0); }
}

console.log(`Fetching ${NX}x${NY} = ${NX * NY} elevation samples from OpenTopoData (${DATASET})...`);
const rows = [];
let min = 1e9, max = -1e9, calls = 0;
for (let j = 0; j < NY; j++) {
  const lat = BOUNDS.south + (BOUNDS.north - BOUNDS.south) * j / (NY - 1);
  const locs = [];
  for (let i = 0; i < NX; i++) locs.push([lat, BOUNDS.west + (BOUNDS.east - BOUNDS.west) * i / (NX - 1)]);
  const vals = [];
  for (let s = 0; s < NX; s += MAX_PER_REQ) {
    if (calls > 0) await new Promise(res => setTimeout(res, 1150));
    vals.push(...await fetchBatch(locs.slice(s, s + MAX_PER_REQ))); calls++;
  }
  rows.push(vals.map(v => Math.round(v * 10) / 10));
  for (const v of vals) { if (v < min) min = v; if (v > max) max = v; }
  if (j % 8 === 0) console.log(`  row ${j + 1}/${NY}, lat ${lat.toFixed(4)}, min ${min} max ${max}`);
}
// SRTM voids are rare here; fill any NaN from neighbours just in case
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (!Number.isFinite(rows[j][i])) {
  const cands = [[j - 1, i], [j + 1, i], [j, i - 1], [j, i + 1]].filter(([a, b]) => rows[a] && Number.isFinite(rows[a][b]));
  rows[j][i] = cands.length ? rows[cands[0][0]][cands[0][1]] : 235;
}
const out = {
  source: 'OpenTopoData public API, dataset SRTM 90m (NASA / USGS SRTM, 90 m)',
  url: 'https://www.opentopodata.org/datasets/srtm/',
  fetched: new Date().toISOString(),
  bounds: BOUNDS, nx: NX, ny: NY, min: +min.toFixed(1), max: +max.toFixed(1),
  note: 'rows run south -> north; columns run west -> east; values are absolute metres above sea level',
  elevation: rows
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Saved ${OUT}: ${NX}x${NY}, elevation ${min.toFixed(1)}..${max.toFixed(1)} m (range ${(max - min).toFixed(1)} m)`);
