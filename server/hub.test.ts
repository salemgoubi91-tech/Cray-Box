import assert from 'node:assert/strict';
import test from 'node:test';
import { deserializePlace } from '../src/scene-format/serializer.ts';
import {
  buildGameInviteUrl,
  filterVisibleGames,
  sortDiscoveryGames,
  type GameListing,
} from '../src/shared/hubSchemas.ts';
import {
  buildLanternBazaarPlace,
  buildPrismArenaPlace,
  buildSkyBridgePlace,
} from './hubPlaces.ts';

function sampleListing(overrides: Partial<GameListing>): GameListing {
  return {
    id: 'game-a',
    titleAr: 'لعبة أ',
    titleEn: 'Game A',
    descriptionAr: 'وصف تجريبي',
    genre: 'hangout',
    genreLabelAr: 'تجمع',
    creatorId: 'creator_1',
    creatorName: 'مبدع',
    maxPlayers: 20,
    visibility: 'public',
    visitCount: 100,
    activePlayers: 0,
    version: '1.0.0',
    thumbnailTheme: 'courtyard',
    accentHex: '#f59e0b',
    gamePassIds: [],
    tags: ['test'],
    updatedAtMs: 1_700_000_000_000,
    ...overrides,
  };
}

test('sortDiscoveryGames ranks accurately by active players, visits, and trending score', () => {
  const games = [
    sampleListing({ id: 'low', titleAr: 'هادئة', activePlayers: 1, visitCount: 5000, genre: 'showcase' }),
    sampleListing({ id: 'hot', titleAr: 'مزدحمة', activePlayers: 14, visitCount: 800, genre: 'obby' }),
    sampleListing({ id: 'mid', titleAr: 'متوسطة', activePlayers: 6, visitCount: 2200, genre: 'arena' }),
  ];

  const byPlayers = sortDiscoveryGames(games, 'players');
  assert.deepEqual(
    byPlayers.map((g) => g.id),
    ['hot', 'mid', 'low'],
  );

  const byVisits = sortDiscoveryGames(games, 'visits');
  assert.deepEqual(
    byVisits.map((g) => g.id),
    ['low', 'mid', 'hot'],
  );

  const byTrending = sortDiscoveryGames(games, 'trending');
  assert.equal(byTrending[0].id, 'hot');

  const onlyObby = sortDiscoveryGames(games, 'players', 'obby');
  assert.deepEqual(onlyObby.map((g) => g.id), ['hot']);

  const searched = sortDiscoveryGames(games, 'players', 'all', 'هادئة');
  assert.deepEqual(searched.map((g) => g.id), ['low']);
});

test('filterVisibleGames hides private and non-friend games from outsiders', () => {
  const games = [
    sampleListing({ id: 'pub', visibility: 'public', creatorId: 'alice' }),
    sampleListing({ id: 'frd', visibility: 'friends', creatorId: 'alice' }),
    sampleListing({ id: 'prv', visibility: 'private', creatorId: 'alice' }),
  ];

  assert.deepEqual(
    filterVisibleGames(games, { uid: 'stranger', friendIds: new Set() }).map((g) => g.id),
    ['pub'],
  );
  assert.deepEqual(
    filterVisibleGames(games, { uid: 'bob', friendIds: new Set(['alice']) }).map((g) => g.id),
    ['pub', 'frd'],
  );
  assert.deepEqual(
    filterVisibleGames(games, { uid: 'alice', friendIds: new Set() }).map((g) => g.id),
    ['pub', 'frd', 'prv'],
  );
});

test('all procedural Hub places pass DataModel schema validation with spawn and solid ground', () => {
  const builders = [buildSkyBridgePlace, buildLanternBazaarPlace, buildPrismArenaPlace];
  for (const build of builders) {
    const doc = build();
    const parsed = deserializePlace(JSON.stringify(doc));
    const spawns = parsed.getSpawnLocations().filter((s) => s.enabled);
    assert.ok(spawns.length >= 1, `${doc.name} must have an enabled SpawnLocation`);
    const collidableParts = doc.nodes.filter(
      (n) => n.className === 'Part' && n.anchored && n.canCollide,
    );
    assert.ok(collidableParts.length >= 5, `${doc.name} must have solid anchored colliders`);
  }
});

test('buildGameInviteUrl creates deterministic one-click game + room links', () => {
  const link = buildGameInviteUrl('https://craybox.example', 'sky-bridge-obby', 'room-alpha');
  const parsed = new URL(link);
  assert.equal(parsed.searchParams.get('game'), 'sky-bridge-obby');
  assert.equal(parsed.searchParams.get('room'), 'room-alpha');
  assert.equal(parsed.searchParams.get('autostart'), '1');
});
