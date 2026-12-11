// Creates, migrates and drops only a uniquely named disposable loopback database.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import postgres from 'postgres';
import { exposeCurrentRuntimeView } from './current-runtime-view.mjs';
import { exposeSearchRuntime } from './search-runtime.mjs';
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Loopback required');
const name = 'studently_search_test_' + randomUUID().replaceAll('-', '');
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
let client; let passed = 0;
const check = async (name, fn) => { await fn(); passed++; console.log('PASS ' + name); };
try {
  await admin.unsafe('CREATE DATABASE "' + name + '"');
  url.pathname = '/' + name; process.env.DATABASE_URL = url.toString();
  client = postgres(url.toString(), { max: 1, onnotice: () => {} });
  await client.unsafe('CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations(id serial primary key,hash text not null,created_at bigint)');
  const journal = JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'));
  // Slice 5 is intentionally restricted to the named local dev database; this
  // isolated suite exercises runtime behavior on the immediately prior schema.
  for (const entry of journal.entries.filter(entry => entry.idx < 38)) {
    const body = await readFile(new URL('../drizzle/' + entry.tag + '.sql', import.meta.url), 'utf8');
    for (const part of body.split('--> statement-breakpoint')) await client.unsafe(part);
    await client`INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES (${createHash('sha256').update(body).digest('hex')},${entry.when})`;
  }
  await exposeCurrentRuntimeView(client);
  await exposeSearchRuntime(client);
  const { searchUnits } = await import('../dist/modules/search/unit-search.service.js');
  const { listListingsQuerySchema: schema } = await import('../dist/modules/listings/listings.schemas.js');
  const { listingsService } = await import('../dist/modules/listings/listings.service.js');
  const { searchService } = await import('../dist/modules/search/search.service.js');
  const promo = await import('../dist/modules/promotions/promotions.service.js');
  const { DEFAULT_PROMOTION_CATALOG } = await import('../dist/config/promotion-catalog.js');
  const config = structuredClone(DEFAULT_PROMOTION_CATALOG);
  config.salesEnabled = true; config.products.forEach(p => p.priceStatus = 'published');
  config.packs.forEach((p,i) => { p.priceStatus = 'published'; p.amountUsdCents = [1200,5000,10000][i]; });
  process.env.PROMOTION_CATALOG_JSON = JSON.stringify(config);
  process.env.PROMOTION_PLACEMENT_ENABLED = 'true';
  const [owner] = await client`INSERT INTO users(role,post_credits,boost_credits,boost_credit_units_version) VALUES ('poster',100,100000,1) RETURNING id`;
  const [other] = await client`INSERT INTO users(role) VALUES ('poster') RETURNING id`;
  const [campus] = await client`INSERT INTO universities(name,slug,active,location) VALUES ('Search campus','search-campus',true,ST_GeogFromText('POINT(35.48 33.89)')) RETURNING id`;
  const units = [];
  for (let i = 0; i < 31; i++) {
    const posterId = i === 5 ? other.id : owner.id;
    let placeId = i > 0 && i < 5 ? units[0].place_id : null;
    if (!placeId) {
      const longitude = i === 5 ? 35.48 : 35.48 + i * 0.001;
      const [place] = await client`INSERT INTO places(owner_id,area,location,electricity,water,wifi_included) VALUES (${posterId},'Hamra',ST_SetSRID(ST_MakePoint(${longitude},33.89),4326)::geography,'solar','state_well_24_7',true) RETURNING id`;
      placeId = place.id;
    }
    const [row] = await client`INSERT INTO listings(poster_id,place_id,unit_type,gender_rule,space_type,property_type,status,availability,monthly_rent_usd,title,published_at,expires_at)
      VALUES (${posterId},${placeId},'private_room','any','private_room','apartment','active','available',${100+i*10},${'Search unit '+i},now()-${i+' hours'}::interval,now()+interval '30 days') RETURNING *`;
    await client`INSERT INTO listing_photos(listing_id,url,sort_order) VALUES (${row.id},'/uploads/1.png',0),(${row.id},'/uploads/2.png',1),(${row.id},'/uploads/3.png',2)`;
    units.push(row);
  }
  const session = randomUUID();
  const search = (q = {}) => searchUnits(schema.parse({ areas: 'Hamra', ...q }), session);
  const ids = rows => rows.map(l => l.id);
  await check('multi-word search matches every token in any order', async () => {
    await client`UPDATE listings SET title='Slice4 whole apt on Bliss' WHERE id=${units[0].id}`;
    const found = await search({ q: 'Bliss Slice4' });
    assert.ok(found.data.some((row) => row.id === units[0].id) || found.featured.some((row) => row.id === units[0].id));
    assert.equal((await search({ q: 'Slice4 Missingword' })).pagination.totalMatching, 0);
    const byPlace = await searchUnits(schema.parse({ campusId: campus.id, q: 'apt Bliss' }), session);
    assert.ok(byPlace.data.some((row) => row.id === units[0].id) || byPlace.featured.some((row) => row.id === units[0].id));
    await client`UPDATE listings SET title=${'Search unit 0'} WHERE id=${units[0].id}`;
  });
  await check('units paginate globally without collapsing place members', async () => {
    const a = await search(), b = await search({ page: '2' });
    assert.equal(a.data.length, 24); assert.equal(b.data.length, 7); assert.equal(a.pagination.total, 31);
    assert.equal(new Set([...ids(a.data), ...ids(b.data)]).size, 31);
    assert.equal(a.data.filter(l => l.placeId === units[0].place_id).length, 5);
    assert.deepEqual(ids(a.data), ids((await search()).data));
    assert.equal((await search({ page: '999' })).pagination.page, 2);
  });
  await check('price asc/desc and campus/point distance sort before pagination', async () => {
    const asc = await search({ sort: 'price_asc', pageSize: '2' });
    const desc = await search({ sort: 'price_desc', pageSize: '2' });
    assert.deepEqual(asc.data.map(l => l.monthlyRentUsd), [100,110]);
    assert.deepEqual(desc.data.map(l => l.monthlyRentUsd), [400,390]);
    for (const location of [{ campusId: campus.id }, { lat: '33.89', lng: '35.48', radiusKm: '20' }]) {
      const r = await search({ ...location, sort: 'distance', pageSize: '2' });
      assert.deepEqual(new Set(ids(r.data)), new Set([units[0].id, units[1].id]));
      assert.ok(r.data.every(l => l.placeId));
      assert.equal((await search({ ...location, sort: 'price_desc', pageSize: '1' })).data[0].id, units[30].id);
      assert.equal((await search({ ...location, sort: 'newest', pageSize: '1' })).data[0].id, units[0].id);
    }
  });
  await check('matcher scores the full population and applies requirements for every sort', async () => {
    const prefs = { version: 1, budget: { value: { min: 390, max: 400 }, importance: 'prefer' } };
    const r = await search({ matcher: JSON.stringify(prefs), sort: 'match', pageSize: '1' });
    assert.equal(r.data[0].id, units[29].id); assert.equal(r.matches[units[29].id].score, 100);
    assert.equal(r.pagination.total, 31); assert.equal(r.widening.strictCount, 2);
    prefs.budget.importance = 'required';
    for (const sort of ['newest','price_asc','price_desc','distance','match']) {
      const result = await search({ matcher: JSON.stringify(prefs), sort });
      assert.equal(result.pagination.total, 2); assert.ok(result.data.every(l => l.monthlyRentUsd >= 390));
    }
    const location = { version: 1, location: { importance: 'required', value: { kind: 'campus', campusId: campus.id, label: 'Forged label', center: {lat:0,lng:0}, radiusKm: 0.01 } } };
    assert.equal((await search({ matcher: JSON.stringify(location) })).pagination.total, 6);
  });
  await check('map gets all matching units and detail siblings use real place membership', async () => {
    const map = await search({ view: 'map', pageSize: '1' }); assert.equal(map.data.length, 31);
    assert.equal(map.data.filter(l => l.placeId === units[0].place_id).length, 5);
    const siblings = await listingsService.listNearby(units[0].id);
    assert.deepEqual(new Set(ids(siblings)), new Set(units.slice(1,5).map(l => l.id)));
    assert.ok(!ids(siblings).includes(units[5].id));
  });
  const buy = (unit, productId) => promo.createPromotion(owner.id, { listingId:unit.id, productId, marketKey:'area:Hamra', mode:'start', autoRenew:false, catalogVersion:config.version, idempotencyKey:randomUUID() });
  await check('detail exposes shared ownership, resolved overrides and separate galleries', async () => {
    const id = units[0].id, placeId = units[0].place_id;
    await client`UPDATE places SET amenities='["parking","balcony"]',generator_amperes=10 WHERE id=${placeId}`;
    await client`UPDATE listings SET place_overrides='{"electricity":"generator_24_7","wifi_included":false,"generator_amperes":null}',unit_amenities='["study_desk"]',amenity_overrides='{"parking":false}' WHERE id=${id}`;
    const [photo] = await client`INSERT INTO place_photos(place_id,url,caption,sort_order) VALUES (${placeId},'/uploads/shared.png','Shared lounge',0) RETURNING id`;
    const detail = await listingsService.getById(id);
    assert.equal(detail.electricity, 'generator_24_7');
    assert.equal(detail.placeContext.defaults.electricity, 'solar');
    assert.equal(detail.placeContext.isMultiUnit, true);
    assert.equal(detail.placeContext.sources.electricity, 'unit');
    assert.equal(detail.placeContext.sources.water, 'place');
    assert.equal(detail.wifiIncluded, false);
    assert.equal(detail.generatorAmperes, null);
    assert.equal(detail.placeContext.sources.generatorAmperes, 'unit');
    assert.deepEqual(new Set(detail.amenities), new Set(['balcony', 'study_desk']));
    assert.deepEqual(detail.placeContext.unitAmenities, ['study_desk']);
    assert.equal(detail.placeContext.amenityOverrides.parking, false);
    assert.equal(detail.placeContext.amenitySources.study_desk, 'unit');
    assert.equal(detail.photos.length, 3);
    assert.equal(detail.sharedPhotos.length, 1);
    assert.equal(detail.sharedPhotos[0].id, photo.id);
    assert.equal('ownerId' in detail.placeContext.defaults, false);
    await client`UPDATE listings SET place_overrides='{}',unit_amenities='[]',amenity_overrides='{}' WHERE id=${id}`;
    const reset = await listingsService.getById(id);
    assert.equal(reset.electricity, 'solar');
    assert.equal(reset.placeContext.sources.electricity, 'place');
    assert.equal(reset.wifiIncluded, true);
    await client`DELETE FROM place_photos WHERE id=${photo.id}`;
    await client`UPDATE places SET amenities='[]',generator_amperes=null WHERE id=${placeId}`;
  });
  await check('multi-unit detection counts active unexpired same-place members independently of public sibling visibility', async () => {
    assert.equal((await listingsService.getById(units[5].id)).placeContext.isMultiUnit, false);
    await client`UPDATE listings SET hidden=true WHERE id=${units[1].id}`;
    assert.equal((await listingsService.getById(units[0].id)).placeContext.isMultiUnit, true);
    assert.ok(!(await listingsService.listNearby(units[0].id)).some(row => row.id === units[1].id));
    await client`UPDATE listings SET hidden=false WHERE id=${units[1].id}`;
    await client`UPDATE listings SET status='archived' WHERE id IN ${client(units.slice(1,5).map(row=>row.id))}`;
    assert.equal((await listingsService.getById(units[0].id)).placeContext.isMultiUnit, false);
    await client`UPDATE listings SET status='active' WHERE id IN ${client(units.slice(1,5).map(row=>row.id))}`;
  });
  await check('Featured is separate, deduplicated across pages; sibling campaigns remain allowed', async () => {
    await buy(units[1], 'featured_7'); await buy(units[2], 'featured_7'); await buy(units[3], 'featured_7');
    const a = await search({ pageSize:'2' }), b = await search({ pageSize:'2', page:'2' });
    assert.equal(a.featured.length, 3); assert.equal(a.pagination.total, 28);
    assert.deepEqual(ids(a.featured), ids(b.featured));
    const all = await search({ view:'map' });
    assert.ok(all.data.every(l => !ids(all.featured).includes(l.id)));
    assert.equal(new Set([...ids(all.featured), ...ids(all.data)]).size,31);
    const filtered = await search({ minRentUsd:'300' }); assert.equal(filtered.featured.length,0);
    const required = await search({matcher:JSON.stringify({version:1,budget:{value:{min:390,max:400},importance:'required'}})});
    assert.equal(required.featured.length,0); assert.equal(required.pagination.total,2);
  });
  await check('priceHistogram matches totalMatching without featured double-counting and ignores price filters', async () => {
    const unfiltered = await search({ pageSize: '2' });
    assert.ok(unfiltered.featured.length > 0);
    assert.ok(unfiltered.priceHistogram);
    assert.ok(unfiltered.priceHistogram.buckets.length >= 20 && unfiltered.priceHistogram.buckets.length <= 30);
    const bucketTotal = unfiltered.priceHistogram.buckets.reduce((sum, b) => sum + b.count, 0);
    assert.equal(bucketTotal, unfiltered.pagination.totalMatching);
    assert.equal(unfiltered.priceHistogram.totalCount, unfiltered.pagination.totalMatching);
    const priceFiltered = await search({ minRentUsd: '300', maxRentUsd: '350' });
    assert.ok(priceFiltered.pagination.totalMatching < unfiltered.pagination.totalMatching);
    assert.deepEqual(priceFiltered.priceHistogram, unfiltered.priceHistogram);
    const matcherBudget = await search({
      matcher: JSON.stringify({ version: 1, budget: { value: { min: 390, max: 400 }, importance: 'required' } }),
    });
    assert.ok(matcherBudget.pagination.totalMatching < unfiltered.pagination.totalMatching);
    assert.deepEqual(matcherBudget.priceHistogram, unfiltered.priceHistogram);
    const narrow = await search({ q: 'Search unit 0' });
    assert.ok(narrow.pagination.totalMatching < 5);
    assert.equal(narrow.priceHistogram, null);
    const mapView = await search({ view: 'map' });
    assert.equal(mapView.priceHistogram, null);
  });
  await check('Bump affects newest only, never price, distance or best match', async () => {
    await buy(units[30], 'bump_3');
    assert.equal((await search({ pageSize:'1' })).data[0].id,units[30].id);
    for (const sort of ['price_asc','distance','match']) {
      const prefs = { version:1, budget:{value:{min:null,max:100},importance:'prefer'} };
      const r = await search({sort, campusId: sort==='distance' ? campus.id : undefined, matcher:JSON.stringify(prefs)});
      assert.equal(r.data[0].id,units[0].id);
      assert.ok(r.data.every(l => l.promotion?.type !== 'bump'));
    }
  });
  await check('legacy boosts are confined to newest and expiry removes their advantage', async () => {
    process.env.PROMOTION_PLACEMENT_ENABLED = 'false';
    await client`UPDATE listings SET boosted_until=now()+interval '1 day' WHERE id=${units[20].id}`;
    assert.equal((await search({pageSize:'1'})).data[0].id,units[20].id);
    assert.equal((await search({sort:'price_asc',pageSize:'1'})).data[0].id,units[0].id);
    await client`UPDATE listings SET boosted_until=now()-interval '1 second' WHERE id=${units[20].id}`;
    assert.equal((await search({pageSize:'1'})).data[0].id,units[0].id);
    process.env.PROMOTION_PLACEMENT_ENABLED = 'true';
  });
  await check('hidden, rented, expired, archived and unconfirmed units are excluded while full shared rooms stay visible (0047)', async () => {
    await client`UPDATE listings SET hidden=true WHERE id=${units[1].id}`;
    await client`UPDATE listings SET availability='rented' WHERE id=${units[2].id}`;
    await client`UPDATE listings SET expires_at=now()-interval '1 hour' WHERE id=${units[3].id}`;
    await client`UPDATE listings SET status='archived' WHERE id=${units[4].id}`;
    await client`UPDATE places SET hidden=true WHERE id=${units[5].place_id}`;
    for (const i of [6,7]) await client`UPDATE listings SET space_type='shared_room',unit_type='shared_bed',beds=2,beds_total=2,beds_available=${i===6?null:0},inventory_needs_confirmation=${i===6} WHERE id=${units[i].id}`;
    for (const q of [{}, {campusId:campus.id}, {lat:'33.89',lng:'35.48',radiusKm:'20'}, {matcher:JSON.stringify({version:1,wifi:{value:true,importance:'prefer'}})}]) {
      const r = await search({...q,view:'map'});
      const found = new Set([...ids(r.data),...ids(r.featured)]);
      units.slice(1,7).forEach(l => assert.ok(!found.has(l.id)));
      assert.ok(found.has(units[7].id), 'full shared room (beds_available=0) stays visible after migration 0047');
    }
    assert.deepEqual(await listingsService.listNearby(units[0].id),[]);
    const suggestions = await searchService.suggest('Hamra');
    assert.ok(suggestions.results.filter(l=>l.type==='place').every(l => !units.slice(5,7).some(u=>u.place_id===l.id)));
  });
  await check('HTTP validates pagination/matcher and returns server metadata', async () => {
    const { default:express } = await import('express');
    const { listingsController } = await import('../dist/modules/listings/listings.controller.js');
    const { errorHandler } = await import('../dist/middleware/error-handler.js');
    const app = express(); app.get('/api/listings',(req,res,next)=>listingsController.list(req,res,next)); app.use(errorHandler);
    const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
    const base = 'http://127.0.0.1:'+server.address().port+'/api/listings';
    try {
      for (const query of ['page=0','pageSize=101','sort=bad','matcher=bad','matcher='+encodeURIComponent(JSON.stringify({version:1,wifi:{value:'yes',importance:'prefer'}}))]) assert.equal((await fetch(base+'?'+query)).status,400);
      const response = await fetch(base+'?pageSize=2&sort=price_desc'); assert.equal(response.status,200);
      const body = await response.json(); assert.equal(body.data.length,2); assert.ok(body.pagination); assert.ok(body.featured); assert.ok(body.matches);
    } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
  });
  console.log('Search scenarios passed: '+passed);
} catch(error) { console.error(error); process.exitCode=1; }
finally { if(client)await client.end(); await admin.unsafe('DROP DATABASE IF EXISTS "'+name+'" WITH (FORCE)'); await admin.end(); }
process.exit(process.exitCode ?? 0);
