import { createMMKV } from 'react-native-mmkv';
import type { LocationSnapshot } from '@/lib/location/location-snapshot';
import { readJson } from '@/lib/mmkv/json';

const storage = createMMKV({ id: 'moni-proposal-location' });
const KEY = 'proposal_location_snapshot_map';

const readMap = () => readJson<Record<string, LocationSnapshot>>(storage, KEY, {});

function writeMap(map: Record<string, LocationSnapshot>) {
  storage.set(KEY, JSON.stringify(map));
}

export function saveProposalLocationSnapshot(proposalId: string, snapshot: LocationSnapshot) {
  const map = readMap();
  map[proposalId] = snapshot;
  writeMap(map);
}

export function getProposalLocationSnapshot(proposalId: string): LocationSnapshot | null {
  return readMap()[proposalId] ?? null;
}

export function clearProposalLocationSnapshot(proposalId: string) {
  const map = readMap();
  if (!(proposalId in map)) return;
  delete map[proposalId];
  writeMap(map);
}
