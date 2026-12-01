import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../../backend/node_modules/esbuild/lib/main.js';
import path from 'node:path';

const frontend = path.resolve(import.meta.dirname, '..');
const bundle = await build({
  stdin: {
    contents: `export * from './features/listings/mobileListingTransitionQueue';`,
    resolveDir: frontend,
    loader: 'ts',
  },
  absWorkingDir: frontend,
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const {
  createMobileListingTransitionQueue,
  pushListingHistory,
  popListingHistory,
} = await import(
  'data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);

test('open request is consumed once and cleared so remounting a host never replays a stale listing', () => {
  const q = createMobileListingTransitionQueue();
  const unmountFirst = q.registerHost('host-1');

  const req = q.enqueueOpen({ id: 'listing-a' }, { scopeKey: 'native-home' });
  assert.ok(req);
  assert.equal(q.getOpen()?.nonce, req.nonce);

  const claimed = q.consumeOpen('host-1', req.nonce);
  assert.equal(claimed?.listing.id, 'listing-a');
  assert.equal(q.getOpen(), null, 'open request must be cleared immediately once consumed');

  // Simulate navigating away to Campus (unmounts host-1) and returning (mounts host-2)
  unmountFirst();
  const unmountSecond = q.registerHost('host-2');
  assert.equal(q.getOpen(), null, 'remounted host must not see any stale open request');
  assert.equal(q.consumeOpen('host-2', req.nonce), null);

  unmountSecond();
});

test('only the single active host can consume open/close requests when multiple hosts are mounted', () => {
  const q = createMobileListingTransitionQueue();
  const unmountOld = q.registerHost('host-old');
  const unmountTop = q.registerHost('host-top');

  assert.equal(q.activeHostId(), 'host-top');
  assert.equal(q.isActiveHost('host-old'), false);
  assert.equal(q.isActiveHost('host-top'), true);

  const openReq = q.enqueueOpen({ id: 'listing-b' });
  assert.ok(openReq);
  assert.equal(q.consumeOpen('host-old', openReq.nonce), null, 'non-active host must not consume');
  assert.equal(q.getOpen()?.nonce, openReq.nonce, 'request remains available for active host');

  const claimed = q.consumeOpen('host-top', openReq.nonce);
  assert.equal(claimed?.listing.id, 'listing-b');
  assert.equal(q.getOpen(), null);

  const closeReq = q.enqueueClose('back');
  assert.ok(closeReq);
  assert.equal(q.consumeClose('host-old', closeReq.nonce), null);
  assert.equal(q.consumeClose('host-top', closeReq.nonce)?.reason, 'back');
  assert.equal(q.getClose(), null);

  unmountTop();
  unmountOld();
});

test('unmounting the active host clears unconsumed pending open and close requests', () => {
  const q = createMobileListingTransitionQueue();
  const unmount = q.registerHost('host-1');

  const req = q.enqueueOpen({ id: 'listing-c' });
  assert.ok(req);
  assert.notEqual(q.getOpen(), null);

  // Unmount before the effect consumes the request
  unmount();
  assert.equal(q.isMounted(), false);
  assert.equal(q.getOpen(), null);
  assert.equal(q.getClose(), null);

  // Enqueuing when unmounted returns null
  assert.equal(q.enqueueOpen({ id: 'listing-d' }), null);
});

test('clearPending wipes open and close requests on close', () => {
  const q = createMobileListingTransitionQueue();
  const unmount = q.registerHost('host-1');

  q.enqueueOpen({ id: 'listing-e' });
  q.enqueueClose('hardware');
  q.clearPending();
  assert.equal(q.getOpen(), null);
  assert.equal(q.getClose(), null);

  unmount();
});

test('in-overlay listing history pushes siblings without duplicates and steps back to root', () => {
  let stack = [{ id: 'A' }];
  stack = pushListingHistory(stack, { id: 'B' });
  assert.deepEqual(stack.map((x) => x.id), ['A', 'B']);

  // Tapping the same listing again does not stack a duplicate
  stack = pushListingHistory(stack, { id: 'B' });
  assert.deepEqual(stack.map((x) => x.id), ['A', 'B']);

  stack = pushListingHistory(stack, { id: 'C' });
  assert.deepEqual(stack.map((x) => x.id), ['A', 'B', 'C']);

  // Back pops C -> B
  const p1 = popListingHistory(stack);
  assert.equal(p1.popped, true);
  assert.deepEqual(p1.nextHistory.map((x) => x.id), ['A', 'B']);

  // Back pops B -> A
  const p2 = popListingHistory(p1.nextHistory);
  assert.equal(p2.popped, true);
  assert.deepEqual(p2.nextHistory.map((x) => x.id), ['A']);

  // At root A, popped=false signals caller to dismiss overlay to feed
  const p3 = popListingHistory(p2.nextHistory);
  assert.equal(p3.popped, false);
  assert.deepEqual(p3.nextHistory.map((x) => x.id), ['A']);
});
