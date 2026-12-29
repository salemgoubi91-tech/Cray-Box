import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DataModel, SceneFormatError } from './datamodel';
import { serializePlace, deserializePlace } from './serializer';
import { buildSamplePlaceDocument } from './sampleGenerator';
import { NodeClassNameSchema, PlaceDocument } from './schema';

const placeJsonPath = path.resolve(process.cwd(), 'src/scene-format/place.json');

test('sample place.json round-trips identically through serialize and deserialize', () => {
  const rawJson = fs.readFileSync(placeJsonPath, 'utf8');
  const model1 = deserializePlace(rawJson);
  const serialized1 = serializePlace(model1, false);
  const model2 = deserializePlace(serialized1);
  const serialized2 = serializePlace(model2, false);

  assert.equal(serialized1, serialized2);
  assert.equal(model1.size, model2.size);
  assert.equal(model1.id, model2.id);
  assert.equal(model1.name, 'Sunlit Courtyard');
});

test('sample place contains every required DataModel className', () => {
  const doc = buildSamplePlaceDocument();
  const model = DataModel.fromDocument(doc);
  const foundClasses = new Set(model.toDocument().nodes.map((n) => n.className));

  for (const expected of NodeClassNameSchema.options) {
    assert.equal(
      foundClasses.has(expected),
      true,
      `Expected className "${expected}" to exist in sample place.json`,
    );
  }
});

test('DataModel tree traversal and mutations preserve parent-child invariants', () => {
  const model = DataModel.fromDocument(buildSamplePlaceDocument());
  const initialCount = model.size;
  const folderId = 'cb999999-0000-4000-8000-000000000001';
  const childPartId = 'cb999999-0000-4000-8000-000000000002';

  model.addNode({
    id: folderId,
    className: 'Folder',
    name: 'TempFolder',
    parentId: model.rootId,
    attributes: {},
    tags: [],
  });
  model.addNode({
    id: childPartId,
    className: 'Part',
    name: 'TempBlock',
    parentId: folderId,
    shape: 'box',
    position: { x: 0, y: 2, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: 1, y: 1, z: 1 },
    color: '#ff0055',
    material: 'studs',
    roughness: 0.5,
    metalness: 0.1,
    transparency: 0,
    anchored: true,
    canCollide: true,
    castShadow: true,
    receiveShadow: true,
    attributes: {},
    tags: [],
  });

  assert.equal(model.size, initialCount + 2);
  assert.equal(model.findFirstChild(model.rootId, 'TempFolder')?.id, folderId);
  assert.equal(model.getDescendants(folderId).length, 1);

  assert.throws(() => model.reparentNode(folderId, childPartId), (err: unknown) => {
    return err instanceof SceneFormatError && err.code === 'CYCLE_DETECTED';
  });

  model.removeNode(folderId);
  assert.equal(model.size, initialCount);
  assert.equal(model.getNode(childPartId), undefined);
});

test('deserializePlace rejects malformed JSON, duplicate UUIDs, and cycles', () => {
  assert.throws(() => deserializePlace('{ bad json'), (err: unknown) => {
    return err instanceof SceneFormatError && err.code === 'INVALID_JSON';
  });

  const base = buildSamplePlaceDocument();
  const dupDoc: PlaceDocument = {
    ...base,
    nodes: [...base.nodes, base.nodes[1]],
  };
  assert.throws(() => deserializePlace(JSON.stringify(dupDoc)), (err: unknown) => {
    return err instanceof SceneFormatError && err.code === 'DUPLICATE_ID';
  });

  const rootId = base.rootId;
  const cyclicNodes = [
    {
      id: rootId,
      className: 'Instance' as const,
      name: 'Workspace',
      parentId: null,
      attributes: {},
      tags: [],
    },
    {
      id: 'cb111111-0000-4000-8000-000000000001',
      className: 'Folder' as const,
      name: 'A',
      parentId: 'cb111111-0000-4000-8000-000000000002',
      attributes: {},
      tags: [],
    },
    {
      id: 'cb111111-0000-4000-8000-000000000002',
      className: 'Folder' as const,
      name: 'B',
      parentId: 'cb111111-0000-4000-8000-000000000001',
      attributes: {},
      tags: [],
    },
  ];
  assert.throws(
    () => deserializePlace(JSON.stringify({ ...base, nodes: cyclicNodes })),
    (err: unknown) => err instanceof SceneFormatError && err.code === 'CYCLE_DETECTED',
  );
});
