// Minimal FIT decoder: record (20), session (18) and file_id (0) messages.

export const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);

const FIT_BASE: Record<number, [number, string]> = {
  0: [1, 'B'], 1: [1, 'b'], 2: [1, 'B'], 3: [2, 'h'], 4: [2, 'H'], 5: [4, 'i'], 6: [4, 'I'], 7: [1, 's'],
  8: [4, 'f'], 9: [8, 'd'], 10: [1, 'B'], 11: [2, 'H'], 12: [4, 'I'], 13: [1, 'B'], 14: [8, 'q'], 15: [8, 'Q'],
  16: [8, 'Q'], 17: [8, 'q'],
};

const INVALID: Record<number, number> = { 0: 255, 1: 127, 2: 255, 3: 32767, 4: 65535, 5: 2147483647, 6: 4294967295, 10: 0, 11: 0, 12: 0 };

/** FIT session message field numbers used by the app. */
export const SESSION = {
  startTime: 2,
  sport: 5,
  totalElapsedTime: 7,
  totalTimerTime: 8,
  totalDistance: 9,
  avgHeartRate: 16,
  maxHeartRate: 17,
} as const;

type FieldValue = number | number[] | string | null;

function readValue(v: DataView, o: number, size: number, base: number, le: boolean): FieldValue {
  const sp = FIT_BASE[base & 31];
  if (!sp) return null;
  const [unit, k] = sp;
  if (k === 's') {
    return String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + o, size)).replace(/\0.*$/, '');
  }
  const vals: number[] = [];
  for (let x = 0; x < size; x += unit) {
    if (x + unit > size) break;
    let n: number | null = null;
    try {
      if (k === 'f') n = v.getFloat32(o + x, le);
      else if (k === 'd') n = v.getFloat64(o + x, le);
      else if (k === 'b') n = v.getInt8(o + x);
      else if (k === 'h') n = v.getInt16(o + x, le);
      else if (k === 'i') n = v.getInt32(o + x, le);
      else if (k === 'q') n = Number(v.getBigInt64(o + x, le));
      else if (k === 'Q') n = Number(v.getBigUint64(o + x, le));
      else if (unit === 1) n = v.getUint8(o + x);
      else if (unit === 2) n = v.getUint16(o + x, le);
      else if (unit === 4) n = v.getUint32(o + x, le);
    } catch {
      /* ignore truncated field */
    }
    if (n !== null && Number.isFinite(n)) vals.push(n);
  }
  const invalid = INVALID[base & 31];
  const good = vals.filter((n) => n !== invalid);
  return good.length === 0 ? null : good.length === 1 ? good[0] : good;
}

export interface FitPoint {
  time: number | null;
  hr: number | null;
  lat: number | null;
  lon: number | null;
  ele: number | null;
}

export interface FitResult {
  pts: FitPoint[];
  session: Record<number, FieldValue>;
  sport: number | null;
  device: FieldValue;
}

const finite = (x: FieldValue | undefined): x is number => typeof x === 'number' && Number.isFinite(x);

export function decodeFit(buffer: ArrayBuffer): FitResult {
  const u = new Uint8Array(buffer);
  const v = new DataView(buffer);
  if (u.length < 14 || String.fromCharCode(...u.slice(8, 12)) !== '.FIT') throw new Error('Invalid FIT file header.');
  const hs = u[0];
  const end = hs + v.getUint32(4, true);
  if (end > u.length || hs < 12) throw new Error('Incomplete FIT file.');
  type Def = { le: boolean; global: number; fields: { num: number; size: number; base: number }[]; dev: { size: number }[] };
  const defs: Record<number, Def> = {};
  const messages: { global: number; fields: Record<number, FieldValue> }[] = [];
  let pos = hs;
  let lastTs: number | null = null;
  while (pos < end) {
    const h = u[pos++];
    const comp = !!(h & 128);
    const local = comp ? (h >> 5) & 3 : h & 15;
    const isDef = !comp && !!(h & 64);
    if (isDef) {
      const le = u[pos + 1] === 0;
      const global = new DataView(buffer, pos + 2, 2).getUint16(0, le);
      const n = u[pos + 4];
      pos += 5;
      const fields: Def['fields'] = [];
      for (let i = 0; i < n; i++) {
        fields.push({ num: u[pos], size: u[pos + 1], base: u[pos + 2] });
        pos += 3;
      }
      const dev: Def['dev'] = [];
      if (h & 32) {
        const nd = u[pos++];
        for (let i = 0; i < nd; i++) {
          dev.push({ size: u[pos + 1] });
          pos += 3;
        }
      }
      defs[local] = { le, global, fields, dev };
      continue;
    }
    const d = defs[local];
    if (!d) throw new Error('FIT data message has no definition.');
    const f: Record<number, FieldValue> = {};
    for (const x of d.fields) {
      f[x.num] = readValue(v, pos, x.size, x.base, d.le);
      pos += x.size;
    }
    for (const x of d.dev) pos += x.size;
    if (comp) {
      const off = h & 31;
      const prev: number = lastTs ?? 0;
      let ts: number = (prev & ~31) | off;
      if (ts < prev) ts += 32;
      f[253] = ts;
      lastTs = ts;
    } else if (finite(f[253])) lastTs = f[253];
    messages.push({ global: d.global, fields: f });
  }
  const session = messages.filter((x) => x.global === 18).at(-1)?.fields ?? {};
  const pts: FitPoint[] = messages
    .filter((x) => x.global === 20)
    .map((x) => {
      const f = x.fields;
      return {
        time: finite(f[253]) ? FIT_EPOCH_MS + f[253] * 1000 : null,
        hr: finite(f[3]) ? f[3] : null,
        lat: finite(f[0]) ? f[0] * (180 / 2147483648) : null,
        lon: finite(f[1]) ? f[1] * (180 / 2147483648) : null,
        ele: finite(f[2]) ? f[2] / 5 - 500 : null,
      };
    });
  return { pts, session, sport: finite(session[SESSION.sport]) ? (session[SESSION.sport] as number) : null, device: messages.find((x) => x.global === 0)?.fields?.[8] ?? null };
}
