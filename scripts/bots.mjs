// Prints how each bot fares. Try a change first: npm run bots -- '{"peelSpeed":8}'
import { carver, flailer, handsOff, holder, human, masher } from '../src/sim/bots.ts';
import { rideOut } from '../src/sim/report.ts';
import { defaultTuning } from '../src/sim/tuning.ts';

const tuning = { ...defaultTuning(), ...JSON.parse(process.argv[2] ?? '{}') };
const bots = {
  'hands off': () => handsOff(),
  'hold right': () => holder(1, 0),
  masher: () => masher(),
  flailer: (seed) => flailer(seed),
  'carver, no pump': () => carver(false),
  'human-like': () => human(),
  'human, slow': () => human(0.35),
  carver: () => carver(true),
};
const rows = {};
for (const [name, make] of Object.entries(bots)) {
  const rides = Array.from({ length: 20 }, (_, i) => rideOut(make(i + 1), i + 1, tuning));
  const mean = (read) => +(rides.reduce((a, r) => a + read(r), 0) / rides.length).toFixed(1);
  const endings = {};
  for (const r of rides) endings[r.ending || 'rode it out'] = (endings[r.ending || 'rode it out'] ?? 0) + 1;
  rows[name] = {
    seconds: mean((r) => r.tick / 120),
    'top m/s': mean((r) => r.topSpeed),
    'tube s': mean((r) => r.tubeTime),
    'air s': mean((r) => r.airTime),
    endings: Object.entries(endings)
      .map(([k, n]) => `${k} ${n}`)
      .join(', '),
  };
}
console.table(rows);
