import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage, onAlarm, onTabRemoved } from '../background/state-machine.js';

const videoId = 'abcdefghijk';
const url = 'https://www.youtube.com/watch?v=' + videoId;
const item = id => Response.json({ items: [{ id }] });
const ok = () => new Response(null, { status: 204 });
const failure = (status = 500, reason = 'failed') =>
  Response.json({ error: { message: reason, errors: [{ reason }] } }, { status });

function storage(data) {
  return {
    get: async () => structuredClone(data),
    set: async patch => Object.assign(data, structuredClone(patch)),
  };
}

async function setup(t, ids = [], tabs = [{ id: 1, url }]) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 });
  const session = {};
  const playlists = Object.fromEntries(ids.map(id => [id, { itemCount: 1, videoIds: [videoId] }]));
  const local = { playlistCache: { playlists } };
  const closed = [];
  const calls = [];
  const replies = [];
  globalThis.chrome = {
    identity: { getAuthToken: async () => ({ token: 'mock' }) },
    storage: { session: storage(session), local: storage(local) },
    tabs: {
      query: async () => tabs,
      get: async id => tabs.find(tab => tab.id === id),
      update: async () => {},
      reload: async () => {},
      remove: async id => closed.push(id),
    },
    scripting: { executeScript: async () => {} },
    alarms: { create() {}, clear() {} },
  };
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new URL(input);
    if (request.pathname.endsWith('/playlists')) {
      return Response.json({ items: ids.map(id => ({
        id, snippet: { title: id }, contentDetails: { itemCount: 1 },
      })) });
    }
    calls.push([options.method || 'GET', request.searchParams.get('playlistId') || request.searchParams.get('id')]);
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    assert.ok(reply, 'Unexpected request');
    return reply;
  });
  const send = (type, fields) => handleMessage({ type, ...fields });
  async function tick(ms) {
    t.mock.timers.tick(ms);
    // A queued no-op waits for asynchronous timer handlers.
    await send('BARRIER');
  }
  async function prepare() {
    const { tab, entries } = await send('PREPARE_REMOVE', { reviewId: session.state.currentTab.reviewId });
    return { reviewId: tab.reviewId, tabId: tab.tabId, videoId, playlistIds: entries.map(e => e.id) };
  }
  await send('START', { windowId: 1, defaultPlaylistId: 'target' });
  await send('CONFIRM_START');
  await tick(300);
  return { session, local, calls, replies, closed, tabs, send, tick, prepare };
}

test('partial delete preserves remaining membership and retries once', async t => {
  const { session, local, replies, calls, closed, prepare, send } = await setup(t, ['a', 'b']);
  const first = await prepare();
  replies.push(item('one'), ok(), item('two'), failure());
  await send('REMOVE_AND_SKIP', first);
  assert.equal(session.state.status, 'paused');
  assert.deepEqual(closed, []);
  assert.deepEqual(session.state.currentTab.existingPlaylists, ['b']);
  assert.deepEqual(session.playlistMap[videoId].map(p => p.id), ['b']);
  assert.deepEqual(local.playlistCache.playlists, {});
  assert.match(session.state.results[0].error, /Removed from 1/);
  assert.ok((await send('REMOVE_AND_SKIP', first)).error);
  replies.push(item('two'), ok());
  await send('REMOVE_AND_SKIP', await prepare());
  assert.deepEqual(calls.slice(4), [['GET', 'b'], ['DELETE', 'two']]);
  assert.equal(session.playlistMap[videoId], undefined);
  assert.deepEqual(session.state.results.map(r => r.status), ['removed']);
  assert.match(session.state.results[0].reason, /2 playlists/);
  assert.deepEqual(closed, [1]);
});

test('quota interruption checkpoints completed playlists and leaves tab open', async t => {
  const { session, replies, closed, prepare, send } = await setup(t, ['a', 'b']);
  replies.push(item('one'), ok(), failure(403, 'quotaExceeded'));
  await send('REMOVE_AND_SKIP', await prepare());
  assert.equal(session.state.status, 'complete');
  assert.ok(session.state.quotaError);
  assert.equal(session.state.results[0].status, 'error');
  assert.deepEqual(session.playlistMap[videoId].map(p => p.id), ['b']);
  assert.deepEqual(closed, []);
});

test('failed lookup, interrupted delete and already absent retry', async t => {
  const { session, replies, closed, prepare, send } = await setup(t, ['a']);
  replies.push(failure(), item('one'), new Error('offline'), Response.json({ items: [] }));
  for (const message of ['failed', 'offline']) {
    await send('REMOVE_AND_SKIP', await prepare());
    assert.equal(session.state.results.length, 1);
    assert.ok(session.state.results[0].error.includes(message));
    assert.deepEqual(closed, []);
  }
  await send('REMOVE_AND_SKIP', await prepare());
  assert.equal(session.state.results[0].status, 'skipped');
  assert.deepEqual(session.playlistMap, {});
});

test('delete all copies across pages before counting a playlist', async t => {
  const { replies, calls, prepare, send, session } = await setup(t, ['a']);
  replies.push(Response.json({ items: [{ id: 'one' }], nextPageToken: 'next' }), item('two'), ok(), ok());
  await send('REMOVE_AND_SKIP', await prepare());
  assert.deepEqual(calls.slice(2), [['DELETE', 'one'], ['DELETE', 'two']]);
  assert.equal(session.state.results[0].reason, 'Removed from 1 playlist');
});

test('confirmation pauses through heartbeat and rejects changed video or review', async t => {
  const { session, tabs, calls, closed, prepare, send, tick } = await setup(t, ['a'], [{ id: 1, url }, { id: 2, url }]);
  const target = await prepare();
  await tick(5000);
  await onAlarm({ name: 'yt-pl-heartbeat' });
  assert.equal(session.state.reviewUntil, null);
  tabs[0].url = 'https://example.org';
  assert.ok((await send('REMOVE_AND_SKIP', target)).error);
  await onTabRemoved(1);
  await tick(300);
  await send('PAUSE');
  assert.ok((await send('REMOVE_AND_SKIP', target)).error);
  assert.deepEqual(calls, []);
  assert.deepEqual(closed, []);
});

test('failed add pauses, retry replaces failure and duplicate tab avoids a second insert', async t => {
  const { session, replies, calls, closed, send, tick } = await setup(t, [], [{ id: 1, url }, { id: 2, url }]);
  replies.push(failure(), ok());
  await send('CONTINUE');
  assert.equal(session.state.status, 'paused');
  assert.deepEqual(closed, []);
  await send('ADD_TO_DEFAULT');
  await tick(300);
  await tick(3000);
  await tick(300);
  assert.equal(session.state.status, 'complete');
  assert.deepEqual(session.state.results.map(r => r.status), ['added', 'skipped']);
  assert.equal(calls.length, 2);
  assert.deepEqual(closed, [1, 2]);
});

test('adjusting the timer cancels the old deadline and fires once', async t => {
  const { send, tick, calls, replies, session } = await setup(t);
  replies.push(failure(409));
  await tick(2000);
  await send('ADJUST_TIMER', { reviewDelayMs: 4000 });
  await tick(3999);
  assert.deepEqual(calls, []);
  await tick(1);
  await send('CONTINUE');
  assert.equal(calls.length, 1);
  assert.equal(session.state.results[0].status, 'skipped');
});

test('finishing during discarded tab reload ignores a late timeout', async t => {
  const { session, send, closed } = await setup(t, [], [{ id: 1, url, discarded: true }]);
  assert.equal(session.state.waitingForTabLoad, 1);
  await send('FINISH');
  await onAlarm({ name: 'tab-load-timeout' });
  assert.equal(session.state.status, 'complete');
  assert.deepEqual(session.state.results, []);
  assert.deepEqual(closed, []);
});

test('a failed refresh stops before preview and never caches a partial list', async t => {
  const { send, session, replies, local } = await setup(t, ['a']);
  await send('RESET');
  replies.push(Response.json({ items: [], nextPageToken: 'more' }), failure());
  const result = await send('START', { windowId: 1, forceRefresh: true });
  assert.match(result.error, /scan every playlist/);
  assert.equal(session.state.status, 'idle');
  assert.deepEqual(local.playlistCache.playlists.a.videoIds, [videoId]);
});

test('a closed failed tab keeps its own row when the next tab has the same video', async t => {
  const { send, session, replies, tick } = await setup(t, [], [{ id: 1, url }, { id: 2, url }]);
  replies.push(failure());
  await send('CONTINUE');
  await onTabRemoved(1);
  await tick(300);
  await send('PAUSE');
  await send('SKIP');
  assert.deepEqual(session.state.results.map(r => r.status), ['error', 'skipped']);
});

test('changed membership invalidates the confirmation without deleting', async t => {
  const { send, session, prepare, calls, closed } = await setup(t, ['a']);
  const target = await prepare();
  session.playlistMap[videoId].push({ id: 'b', title: 'b' });
  assert.ok((await send('REMOVE_AND_SKIP', target)).error);
  assert.deepEqual(calls, []);
  assert.deepEqual(closed, []);
  assert.equal(session.state.status, 'paused');
});

test('quota on an automatic add ends the timer and keeps the tab open', async t => {
  const { session, replies, tick, closed } = await setup(t);
  replies.push(failure(403, 'dailyLimitExceeded'));
  await tick(3000);
  assert.equal(session.state.status, 'complete');
  assert.equal(session.state.reviewUntil, null);
  assert.equal(session.state.results[0].status, 'error');
  assert.deepEqual(closed, []);
});
