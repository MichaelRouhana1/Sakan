import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../../backend/node_modules/esbuild/lib/main.js';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const result = await build({ stdin: { contents: "export { groupsToLayerData, featuredGroupsToLayerData, WEB_PIN_LAYERS, WEB_FEATURED_GEM_LAYER, WEB_FEATURED_LABEL_LAYER, WEB_CLUSTER_LAYER, WEB_PIN_LAYER } from './lib/webMapLayers.web';", resolveDir: root, loader: 'ts' },
  absWorkingDir: root, bundle: true, write: false, platform: 'node', format: 'esm' });
const {
  groupsToLayerData,
  featuredGroupsToLayerData,
  WEB_PIN_LAYERS,
  WEB_FEATURED_GEM_LAYER,
  WEB_FEATURED_LABEL_LAYER,
  WEB_CLUSTER_LAYER,
  WEB_PIN_LAYER,
} = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`);
const group = (id, price, count, lng = 35.48) => ({ id, displayPriceUsd: price, count, lng, lat: 33.899, listings: [] });

test('GL data has one feature per place with stable identity, minimum price and matching-unit count', () => {
  const groups = [group('place:b', 300, 2), group('place:a', 420, 1)];
  const data = groupsToLayerData(groups);
  assert.equal(data.features.length, 2);
  assert.equal(data.features[1].id, 'place:b');
  assert.deepEqual(data.features[1].properties, { groupId: 'place:b', price: 300, memberCount: 2, label: 'from $300 · 2', image: 'studently-price-image:from%20%24300%20%C2%B7%202', activeImage: 'studently-price-image:highlight:from%20%24300%20%C2%B7%202' });
  assert.deepEqual(data.features[1].geometry.coordinates, [35.48, 33.899]);
  assert.equal(groups[0].id, 'place:b');
  assert.deepEqual(groupsToLayerData([...groups].reverse()), data);
});

test('real price, member-count and coordinate edits reach GL data; preview preserves its count label', () => {
  const initial = groupsToLayerData([group('a', 420, 1)]);
  assert.equal(initial.features[0].properties.label, '$420');
  assert.equal(groupsToLayerData([group('a', 420, 1)], true).features[0].properties.label, '$420 · 1');
  const edited = groupsToLayerData([group('a', 450, 3, 35.49)]);
  assert.equal(edited.features[0].properties.label, 'from $450 · 3');
  assert.equal(edited.features[0].geometry.coordinates[0], 35.49);
  assert.notEqual(edited.features[0].properties.image, initial.features[0].properties.image);
});

test('featured GL data builds unclustered tag sprites and keeps featured layers above clusters', () => {
  const featured = featuredGroupsToLayerData([{ ...group('featured:room-a', 540, 1), isFeatured: true }]);
  assert.equal(featured.features.length, 1);
  assert.equal(featured.features[0].id, 'featured:room-a');
  assert.deepEqual(featured.features[0].properties, {
    groupId: 'featured:room-a',
    price: 540,
    memberCount: 1,
    label: '$540',
    tagImage: 'studently-featured-tag:%24540',
    activeTagImage: 'studently-featured-tag:highlight:%24540',
  });
  const clusterIdx = WEB_PIN_LAYERS.indexOf(WEB_CLUSTER_LAYER);
  const pinIdx = WEB_PIN_LAYERS.indexOf(WEB_PIN_LAYER);
  const gemIdx = WEB_PIN_LAYERS.indexOf(WEB_FEATURED_GEM_LAYER);
  const labelIdx = WEB_PIN_LAYERS.indexOf(WEB_FEATURED_LABEL_LAYER);
  assert.ok(gemIdx > clusterIdx && gemIdx > pinIdx);
  assert.ok(labelIdx > gemIdx);
});
