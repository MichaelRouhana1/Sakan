import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../lib/nativeMapCamera.ts', import.meta.url), 'utf8');
const projectionSource = await readFile(new URL('../lib/mapboxCamera.ts', import.meta.url), 'utf8');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
const projectionExports = {};
vm.runInNewContext(ts.transpileModule(projectionSource, { compilerOptions }).outputText, { exports: projectionExports });
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions }).outputText, {
  exports,
  require: (name) => { assert.equal(name, '@/lib/mapboxCamera'); return projectionExports; },
});
const { mapboxZoomForRegion, regionFromMapboxCamera, regionForMapboxFocus, regionFromZoom } = exports;

test('converting a legacy camera target keeps its visible longitude span in Mapbox', () => {
  const width = 390;
  const region = regionFromZoom(33.9, 35.48, 17, width, 840);
  assert.equal(mapboxZoomForRegion(region.longitudeDelta, width), 16);
});

test('a selected Hamra pin stays centered above the native carousel at Mapbox zoom', () => {
  const pinLatitude = 33.8975;
  const mapHeight = 880;
  const cover = 420;
  const zoom = 17;
  const center = regionForMapboxFocus(pinLatitude, 35.481, 390, mapHeight, cover, zoom);
  const projectedY = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
  const pinY = mapHeight / 2 + (projectedY(pinLatitude) - projectedY(center.latitude)) * 512 * 2 ** zoom;
  assert.ok(Math.abs(pinY - (mapHeight - cover) / 2) < 0.01);
  assert.equal(mapboxZoomForRegion(center.longitudeDelta, 390), zoom);
});

test('Mapbox viewport callbacks retain the camera center and actual, asymmetric bounds', () => {
  const bounds = { sw: [35.47, 33.89], ne: [35.5, 33.91] };
  const region = regionFromMapboxCamera({ center: [35.48, 33.90], bounds, zoom: 15 });
  assert.equal(region.longitude, 35.48);
  assert.equal(region.latitude, 33.90);
  assert.equal(region.zoom, 15);
  assert.deepEqual(Array.from(region.bbox), [35.47, 33.89, 35.5, 33.91]);
});

test('invalid or zero-area native bounds never become a listing-fetch viewport', () => {
  assert.equal(regionFromMapboxCamera({
    center: [35.48, 33.90], bounds: { sw: [35.48, 33.90], ne: [35.48, 33.90] }, zoom: 15,
  }), null);
  assert.equal(regionFromMapboxCamera({
    center: [35.48, 33.90], bounds: { sw: [35.47, 33.89], ne: [NaN, 33.91] }, zoom: 15,
  }), null);
});

test('the Expo Go fallback can load without evaluating the Mapbox SDK', async () => {
  const source = await readFile(new URL('../components/listings/NativeBrowseMap.tsx', import.meta.url), 'utf8');
  const adapter = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const adapterExports = {};
  vm.runInNewContext(adapter, {
    exports: adapterExports,
    require(name) {
      if (name === '@rnmapbox/maps') throw new Error('Expo Go has no linked Mapbox SDK');
      if (name === 'react') return { forwardRef: (render) => render };
      if (name === 'react-native') return { NativeModules: {}, StyleSheet: { create: (rules) => rules } };
      if (name === '@/constants/theme') return { Studently: { color: {} } };
      return {};
    },
  });
  assert.equal(adapterExports.hasNativeMapbox, false);
  assert.equal(typeof adapterExports.BrowseMapSurface, 'function');
});

test('native price sources keep stable place IDs, cluster weights and featured pins separate', async () => {
  const source = await readFile(new URL('../lib/nativeBrowseMapPins.ts', import.meta.url), 'utf8');
  const pins = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions }).outputText, {
    exports: pins,
    require(name) {
      assert.equal(name, '@/lib/campusPinLabel');
      return { campusPinLabel: (campus) => campus.name };
    },
  });
  const ordinary = { id: 'place:hamra', lat: 33.897, lng: 35.48, displayPriceUsd: 1250, count: 3 };
  const featured = { ...ordinary, id: 'featured:studio', displayPriceUsd: 480, count: 1, isFeatured: true };
  const result = pins.listingPinSources([ordinary, featured, { ...ordinary, lng: NaN }]);
  assert.equal(result.regular.features.length, 1);
  assert.equal(result.regular.features[0].properties.memberCount, 3);
  assert.equal(result.regular.features[0].properties.priceLabel, '$1,250 · 3');
  assert.ok(result.featured.features[0].properties.pillWidth >= 44);
  assert.deepEqual(Array.from(result.featured.features[0].geometry.coordinates), [35.48, 33.897]);
  assert.equal(result.byId.get('featured:studio'), result.featured.features[0]);
  const campus = pins.campusPinSource([{ slug: 'aub', name: 'AUB', lat: 33.9, lng: 35.48 }]);
  assert.equal(campus.features[0].properties.campusSlug, 'aub');
});
