import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../../backend/node_modules/esbuild/lib/main.js';
import path from 'node:path';
import {fixture,photos} from './creation-wizard-fixtures.mjs';
const root=path.resolve(import.meta.dirname,'..');
const bundle=await build({stdin:{contents:`export * from './features/listings/create/v2/model'; export * from './constants/webLayout';`,loader:'ts',resolveDir:root},bundle:true,write:false,format:'esm',platform:'node'});
const m=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const base=()=>fixture(m,'10000000-0000-4000-8000-000000000001','http://localhost:3002');
const wizardOrder = ['place-intro', ...m.PLACE_SCREENS, 'unit-intro', ...m.UNIT_SCREENS];
function finished(){let p=base();for(const _ of wizardOrder)p=m.reduceWizard(p,{type:'next'});return p;}
test('Place intro, four place forms, Unit intro, five unit screens, another and Review run in order',()=>{let p=base();for(const screen of wizardOrder){assert.equal(p.position.screen,screen);p=m.reduceWizard(p,{type:'next'});}assert.equal(p.position.screen,'another');assert.equal(m.reduceWizard(p,{type:'back'}).position.screen,'card');p=m.reduceWizard(p,{type:'review'});assert.deepEqual(m.screenErrors(p),[]);});

test('Place intro needs no fields and Back restores it without clearing the place', () => {
  const intro = m.newWizard('unit');
  assert.equal(intro.position.screen, 'place-intro');
  assert.equal(m.restoreWizard(m.persistable(intro)).position.screen, 'place-intro');
  const placeType = m.reduceWizard(intro, {type: 'next'});
  assert.equal(placeType.position.screen, 'place-type');
  assert.deepEqual(placeType.completedPlace, []);
  assert.equal(m.restoreWizard(placeType).position.screen, 'place-type');
  assert.equal(m.reduceWizard(placeType, {type: 'next'}), placeType);
  const selected = m.reduceWizard(placeType, {type: 'kind', kind: 'building'});
  const back = m.reduceWizard(selected, {type: 'back'});
  assert.equal(back.position.screen, 'place-intro');
  assert.equal(m.reduceWizard(back, {type: 'next'}).place.kind, 'building');
  assert.equal(m.newWizard('unit', 'existing').position.screen, 'layout');
});
test('copy is independent, appends suffix within title limit, and clears photos',()=>{let p=finished();const source=p.units[0].id;p=m.reduceWizard(p,{type:'unit',id:source,patch:{title:'a'.repeat(60)}});p=m.reduceWizard(p,{type:'add',id:'copy',copyFrom:source});assert.equal(p.units[1].data.title.length,60);assert.ok(p.units[1].data.title.endsWith(' (copy)'));assert.deepEqual(p.units[1].data.photos,[]);p=m.reduceWizard(p,{type:'unit',id:'copy',patch:{monthlyRentUsd:'900'}});assert.equal(p.units[0].data.monthlyRentUsd,'650');});
test('blank never appends copy and has no inherited unit values',()=>{let p=finished();p=m.reduceWizard(p,{type:'add',id:'blank'});assert.equal(p.units[1].data.title,'');assert.equal(p.units[1].data.monthlyRentUsd,'');assert.equal(p.units[1].data.furnishingType,null);assert.deepEqual(p.units[1].data.photos,[]);});
test('existing place skips all shared screens and is read-only',()=>{let p=base();p.place.id='10000000-0000-4000-8000-000000000002';p.completedPlace=[...m.PLACE_SCREENS];p.position.screen='layout';assert.equal(m.reduceWizard(p,{type:'back'}).position.screen,'layout');assert.equal(m.reduceWizard(p,{type:'editPlace'}),p);assert.equal(m.reduceWizard(p,{type:'place',patch:{area:'Verdun'}}),p);});
test('Unit intro resumes from a saved draft and sits between rules and the first layout', () => {
  assert.deepEqual(m.PLACE_SCREENS, ['place-type', 'location', 'utilities', 'rules']);
  let p = m.reduceWizard(base(), {type: 'next'});
  for (const step of m.PLACE_SCREENS) {
    assert.equal(p.position.screen, step);
    p = m.reduceWizard(p, {type: 'next'});
  }
  assert.deepEqual(p.completedPlace, m.PLACE_SCREENS);
  assert.deepEqual(p.position, {screen: 'unit-intro', unitId: p.units[0].id});
  assert.deepEqual(m.screenErrors(p), []);
  assert.deepEqual(m.restoreWizard(m.persistable(p)).position, p.position);
  assert.equal(m.reduceWizard(p, {type: 'back'}).position.screen, 'rules');
  const layout = m.reduceWizard(p, {type: 'next'});
  assert.deepEqual(layout.position, {screen: 'layout', unitId: p.units[0].id});
  assert.deepEqual(m.restoreWizard(m.persistable(layout)).position, layout.position);
  assert.equal(m.reduceWizard(layout, {type: 'back'}).position.screen, 'unit-intro');
});

test('editing completed Place details returns to the current unit screen', () => {
  const draft = m.reduceWizard(finished(), {type: 'add', id: 'second'});
  let edited = m.reduceWizard(draft, {type: 'editPlace'});
  for (const _ of m.PLACE_SCREENS) edited = m.reduceWizard(edited, {type: 'next'});
  assert.deepEqual(edited.position, {screen: 'layout', unitId: 'second'});
});

test('old photo positions open the first unit and preserve both galleries', () => {
  const saved = m.reduceWizard(finished(), {type: 'add', id: 'second'});
  saved.position.screen = 'building-photos';
  saved.returnTo = {...saved.position};
  saved.completedPlace.push('building-photos');
  saved.place.photos = photos('http://localhost:3002', 'building');
  const restored = m.restoreWizard(saved);
  assert.deepEqual(restored.position, {screen: 'photos', unitId: saved.units[0].id});
  assert.deepEqual(restored.returnTo, restored.position);
  assert.deepEqual(restored.completedPlace, m.PLACE_SCREENS);
  assert.deepEqual(restored.units, saved.units);
  assert.deepEqual(restored.place, saved.place);
  saved.position = {screen: 'rent', unitId: 'second'};
  assert.deepEqual(m.restoreWizard(saved).position, saved.position);
});

test('Next requires ready room photos and validates the optional shared gallery', () => {
  const p = base();
  p.position.screen = 'photos';
  const ready = Array.from({length: 16}, (_, i) => ({...p.units[0].data.photos[0], localId: 'photo-' + i}));
  const withPhotos = (id, update) => m.reduceWizard(p, {type: 'gallery', id, update});
  const canAdvance = draft => m.reduceWizard(draft, {type: 'next'}).position.screen === 'rent';
  for (const n of [0, 2, 3, 15, 16]) {
    assert.equal(canAdvance(withPhotos(p.position.unitId, ready.slice(0, n))), n >= 3 && n <= 15);
    assert.equal(canAdvance(withPhotos('place', ready.slice(0, n))), n <= 15);
  }
  for (const status of ['uploading', 'error']) {
    const pending = {...ready[3], status};
    assert.equal(canAdvance(withPhotos(p.position.unitId, [...ready.slice(0, 3), pending])), false);
    const shared = withPhotos('place', [pending]);
    assert.deepEqual(m.screenErrors(shared), ['sharedPhotos']);
    assert.equal(canAdvance(shared), false);
    assert.ok(m.screenErrors(m.reduceWizard(shared, {type: 'review'})).some(e => e.includes('sharedPhotos')));
    shared.place.id = 'existing';
    assert.equal(canAdvance(shared), true);
  }
});
test('Review edits return directly and preserve independent units',()=>{let p=finished();p=m.reduceWizard(p,{type:'review'});p=m.reduceWizard(p,{type:'editUnit',id:p.units[0].id});for(let i=0;i<5;i++)p=m.reduceWizard(p,{type:'next'});assert.equal(p.position.screen,'review');});
test('opening Place after the last unit is removed stays saveable',()=>{let p=finished();p=m.reduceWizard(p,{type:'remove',id:p.units[0].id});p=m.reduceWizard(p,{type:'editPlace'});assert.equal(p.position.screen,'place-type');assert.equal(p.units.length,1);assert.equal(p.position.unitId,p.units[0].id);});
test('a later unit starts at layout and Back returns to the previous unit summary',()=>{let p=m.reduceWizard(finished(),{type:'add',id:'second'});assert.deepEqual(p.position,{screen:'layout',unitId:'second'});p=m.reduceWizard(p,{type:'back'});assert.equal(p.position.screen,'another');assert.equal(p.units.length,2);});
test('late uploads use stable unit IDs and cannot recreate removed units',()=>{let p=m.reduceWizard(finished(),{type:'add',id:'second'});const first=p.units[0].id;p=m.reduceWizard(p,{type:'gallery',id:first,update:x=>x.map(a=>({...a,caption:'Updated'}))});assert.deepEqual(p.units[1].data.photos,[]);p=m.reduceWizard(p,{type:'remove',id:first});p=m.reduceWizard(p,{type:'gallery',id:first,update:photos('http://localhost:3002','late')});assert.equal(p.units.length,1);assert.deepEqual(p.units[0].data.photos,[]);});
test('20-unit maximum and building rental restrictions are enforced',()=>{let p=finished();p=m.reduceWizard(p,{type:'unit',id:p.units[0].id,patch:{spaceType:'private_room'}});assert.ok(m.unitErrors(p,p.units[0].id,'layout').length);for(let i=1;i<20;i++)p=m.reduceWizard(p,{type:'add',id:`u-${i}`});assert.equal(m.reduceWizard(p,{type:'add',id:'extra'}),p);});
test('empty batch is blocked; interrupted photos restore in a recoverable state',()=>{let p=finished();p=m.reduceWizard(p,{type:'remove',id:p.units[0].id});assert.ok(m.screenErrors(p).includes('Add at least one unit'));p=m.reduceWizard(p,{type:'back'});assert.equal(p.position.screen,'layout');assert.equal(p.units.length,1);assert.equal(p.units[0].data.title??'','');assert.equal(m.reduceWizard(p,{type:'back'}).position.screen,'unit-intro');const saved=m.persistable({...base(),place:{...base().place,photos:[{localId:'x',uri:'blob:lost',status:'uploading'}]}});assert.equal(saved.place.photos[0].status,'error');assert.equal(saved.place.photos[0].uri,'');});

test('parking keeps the existing included-in-rent default and respects an explicit override',()=>{let p=base();p.place.data.amenities=[];p.place.data.parkingIncludedInRent=false;p=m.reduceWizard(p,{type:'place',patch:{amenities:['parking']}});assert.equal(p.place.data.parkingIncludedInRent,true);p=m.reduceWizard(p,{type:'place',patch:{parkingIncludedInRent:false}});p=m.reduceWizard(p,{type:'place',patch:{amenities:['parking','wifi']}});assert.equal(p.place.data.parkingIncludedInRent,false);p=m.reduceWizard(p,{type:'place',patch:{amenities:[]}});assert.equal(p.place.data.parkingIncludedInRent,false);});

test('USD pricing blocks the Gemmayzeh mistake before Review while allowing normal and boundary amounts',()=>{
  for(const monthlyRentUsd of ['650','10000']) {
    const p=base();p.units[0].data.monthlyRentUsd=monthlyRentUsd;
    p.units[0].data.depositPreset='2';
    assert.deepEqual(m.unitErrors(p,p.units[0].id,'rent'),[]);
  }
  for(const monthlyRentUsd of ['234432','10001','0','650.5']) {
    const p=base();p.units[0].data.monthlyRentUsd=monthlyRentUsd;
    assert.ok(m.unitErrors(p,p.units[0].id,'rent').includes('monthlyRentUsd'));
    p.position.screen='rent';
    assert.equal(m.reduceWizard(p,{type:'next'}),p);
  }
  for(const securityDepositUsd of ['234432','20001','-1']) {
    const p=base();p.units[0].data.depositPreset='custom';p.units[0].data.securityDepositUsd=securityDepositUsd;
    assert.ok(m.unitErrors(p,p.units[0].id,'rent').includes('securityDepositUsd'));
  }
});

test('progress segments and step labels group card and another under Review', () => {
  assert.deepEqual(m.UNIT_PROGRESS_SCREENS, ['layout', 'photos', 'rent', 'copy']);
  assert.deepEqual(m.REVIEW_PROGRESS_SCREENS, ['card', 'another', 'review']);

  const fullFlow = [...wizardOrder, 'another', 'review', 'success'];
  const expectedPhases = {
    'place-intro': 'place', 'place-type': 'place', location: 'place', utilities: 'place', rules: 'place',
    'unit-intro': 'unit', layout: 'unit', photos: 'unit', rent: 'unit', copy: 'unit',
    card: 'review', another: 'review', review: 'review', success: 'review',
  };
  const expectedLabels = {
    'place-type': 'Place · 1 of 4', location: 'Place · 2 of 4', utilities: 'Place · 3 of 4', rules: 'Place · 4 of 4',
    layout: 'Unit 1 · 1 of 4', photos: 'Unit 1 · 2 of 4', rent: 'Unit 1 · 3 of 4', copy: 'Unit 1 · 4 of 4',
    card: 'Review · 1 of 3', another: 'Review · 2 of 3', review: 'Review · 3 of 3', success: 'Your place, together',
  };

  let prevSum = -1;
  for (const screen of fullFlow) {
    assert.equal(m.wizardProgressPhase(screen), expectedPhases[screen], `phase for ${screen}`);
    if (expectedLabels[screen]) assert.equal(m.wizardStepLabel(screen, 0), expectedLabels[screen], `label for ${screen}`);
    const segs = m.mobileWizardProgress(screen);
    const sum = segs[0] + segs[1] + segs[2];
    assert.ok(sum > prevSum, `progress strictly increases on ${screen}`);
    prevSum = sum;
  }

  assert.deepEqual(m.mobileWizardProgress('place-intro'), [0, 0, 0]);
  assert.deepEqual(m.mobileWizardProgress('place-type'), [0.2, 0, 0]);
  assert.deepEqual(m.mobileWizardProgress('rules'), [0.8, 0, 0]);
  assert.deepEqual(m.mobileWizardProgress('unit-intro'), [1, 0, 0]);
  assert.deepEqual(m.mobileWizardProgress('layout'), [1, 0.2, 0]);
  assert.deepEqual(m.mobileWizardProgress('copy'), [1, 0.8, 0]);
  assert.deepEqual(m.mobileWizardProgress('card'), [1, 1, 0.25]);
  assert.deepEqual(m.mobileWizardProgress('another'), [1, 1, 0.5]);
  assert.deepEqual(m.mobileWizardProgress('review'), [1, 1, 0.75]);
  assert.deepEqual(m.mobileWizardProgress('success'), [1, 1, 1]);

  let p = base();
  while (p.position.screen !== 'copy') p = m.reduceWizard(p, { type: 'next' });
  assert.equal(m.unitProgressComplete(p, p.units[0]), false);
  p = m.reduceWizard(p, { type: 'next' });
  assert.equal(p.position.screen, 'card');
  assert.equal(p.position.unitId, p.units[0].id);
  assert.equal(m.wizardProgressPhase(p.position.screen), 'review');
  assert.equal(m.unitProgressComplete(p, p.units[0]), true);

  p = m.reduceWizard(p, { type: 'next' });
  assert.equal(p.position.screen, 'another');
  assert.equal(m.wizardProgressPhase(p.position.screen), 'review');

  const copied = m.reduceWizard(p, { type: 'add', id: 'unit-2', copyFrom: p.units[0].id });
  assert.equal(copied.position.screen, 'layout');
  assert.equal(copied.position.unitId, 'unit-2');
  assert.equal(m.wizardProgressPhase(copied.position.screen), 'unit');
  assert.equal(m.wizardStepLabel(copied.position.screen, 1), 'Unit 2 · 1 of 4');
  assert.equal(m.unitProgressComplete(copied, copied.units[0]), true);
  assert.equal(m.unitProgressComplete(copied, copied.units[1]), false);

  const blank = m.reduceWizard(p, { type: 'add', id: 'unit-2-blank' });
  assert.equal(blank.position.screen, 'layout');
  assert.equal(blank.position.unitId, 'unit-2-blank');
  assert.equal(m.wizardProgressPhase(blank.position.screen), 'unit');
  assert.equal(m.wizardStepLabel(blank.position.screen, 1), 'Unit 2 · 1 of 4');
});

test('searchPageCardWidths matches FindBrowse list and 3-col grid widths across viewports and scales', () => {
  // 1920px at scale 1.0 (capped by WEB_CONTENT_MAX = 1600):
  // inner = 1600 - 64 = 1536; list = 1536 - 24 - 300 = 1212; grid = (1212 - 40) / 3
  const w1920 = m.searchPageCardWidths(1920, 1, 1905);
  assert.equal(w1920.columns, 3);
  assert.equal(w1920.listWidth, 1212);
  assert.ok(Math.abs(w1920.gridWidth - (1212 - 40) / 3) < 1e-6);

  // 1920px at scale 1.1 (capped by 1600 * 1.1 = 1760):
  // inner = 1760 - 70.4 = 1689.6; list = 1689.6 - 26.4 - 330 = 1333.2; grid = (1333.2 - 44) / 3
  const w1920s = m.searchPageCardWidths(1920, 1.1, 1905);
  assert.equal(w1920s.columns, 3);
  assert.ok(Math.abs(w1920s.listWidth - 1333.2) < 1e-6);
  assert.ok(Math.abs(w1920s.gridWidth - (1333.2 - 44) / 3) < 1e-6);

  // 1440px with 15px Windows scrollbar (shell = 1425) at scale 1.0:
  // inner = 1425 - 64 = 1361; list = 1361 - 24 - 300 = 1037; grid = (1037 - 40) / 3
  const w1440 = m.searchPageCardWidths(1440, 1, 1425);
  assert.equal(w1440.columns, 3);
  assert.equal(w1440.listWidth, 1037);
  assert.ok(Math.abs(w1440.gridWidth - (1037 - 40) / 3) < 1e-6);

  // Tablet web (900px, scale 1.0): no sidebar, 2 columns
  const w900 = m.searchPageCardWidths(900, 1, 900);
  assert.equal(w900.columns, 2);
  assert.equal(w900.listWidth, 836);
  assert.equal(w900.gridWidth, 408);
});
