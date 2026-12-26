/** Combine two devices' copies without dropping anything either one holds. */
import { activityIdentity } from '../domain/activity';
import type { Activity } from '../domain/types';
import { hash } from './sync';
import type { RaceRecord, Workspace } from './workspace';

export function mergeHistory(local: Activity[], cloud: Activity[]): Activity[] {
  const prints = new Set(cloud.map((a) => a.fingerprint).filter(Boolean));
  const identities = new Set(cloud.map(activityIdentity));
  return [...cloud, ...local.filter((a) => !(a.fingerprint && prints.has(a.fingerprint)) && !identities.has(activityIdentity(a)))];
}

const isBlank = (r: RaceRecord) => !r.race.raceName && !r.race.date && !r.course && !r.stops.length && !r.features.length;

export function racesOf(w: Workspace): RaceRecord[] {
  const { id, race, strategy, report, lat, lon, course, courseFile, stops, features, forecast } = { ...w, id: w.raceId ?? 'current' };
  return [{ id, race, strategy, report, lat, lon, course, courseFile, stops, features, forecast }, ...(w.otherRaces ?? [])];
}

// Values the app fills in by itself, which should not beat something the athlete typed.
const DEFAULTS = ['', 'Trail Runner', 'Intermediate', 'some'];

export function mergeWorkspace(local: Workspace, cloud: Workspace): Workspace {
  const localNewer = local.savedAt > cloud.savedAt;
  const races = new Map(racesOf(cloud).filter((r) => !isBlank(r)).map((r) => [r.id, r]));
  let openId = cloud.raceId ?? 'current';
  for (const mine of racesOf(local).filter((r) => !isBlank(r))) {
    const theirs = races.get(mine.id);
    let id = mine.id;
    if (theirs && hash(theirs) !== hash(mine)) {
      const sameRace = theirs.race.raceName === mine.race.raceName && theirs.race.date === mine.race.date;
      // Two different races can share an id (every device starts with "current"): keep both.
      if (!sameRace) id = `${mine.id}-${hash(mine)}`;
      if (!sameRace || localNewer) races.set(id, { ...mine, id });
    } else races.set(id, mine);
    if (mine.id === (local.raceId ?? 'current')) openId = id;
  }
  const [first, second] = localNewer ? [local, cloud] : [cloud, local];
  const profile = { ...first.profile };
  for (const key of Object.keys(profile) as (keyof typeof profile)[]) {
    if (DEFAULTS.includes(profile[key]) && !DEFAULTS.includes(second.profile[key])) profile[key] = second.profile[key];
  }
  const all = [...races.values()];
  if (!all.length) return first;
  const open = all.find((r) => r.id === openId) ?? all[0];
  const { id, ...fields } = open;
  return { ...first, ...fields, profile, raceId: id, otherRaces: all.filter((r) => r !== open), ownershipConfirmed: local.ownershipConfirmed && cloud.ownershipConfirmed };
}

export const mergePrefs = (local: Record<string, string>, cloud: Record<string, string>) => ({ ...local, ...cloud });

/** Order does not matter: the app re-sorts history when it loads it. */
export const historyDigest = (activities: Activity[]) => hash(activities.map(hash).sort());

/** The saved setup without the fields that change on every write. */
export const workspaceDigest = ({ savedAt: _at, result: _result, ...rest }: Workspace) => hash(rest);
