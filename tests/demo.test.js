import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDemo } from '../src/run.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KEY = 'test-key-not-real';
const quiet = () => {};
const tempOut = () => join(mkdtempSync(join(tmpdir(), 'receptionist-')), 'out');

function fakeFetch(respond = () => new Response(Buffer.from('mp3|'))) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return respond();
  };
  return { fetch, calls };
}

test('without a key the demo makes no network calls and writes no files', async () => {
  const { fetch, calls } = fakeFetch();
  const outDir = tempOut();
  const demo = await runDemo({ env: {}, fetch, outDir, print: quiet });
  assert.equal(calls.length, 0);
  assert.equal(existsSync(outDir), false);
  assert.equal(demo.results.length, 5);
});

test('with a key every line is spoken, one file per call', async () => {
  const { fetch, calls } = fakeFetch();
  const outDir = tempOut();
  const demo = await runDemo({ env: { ELEVENLABS_API_KEY: KEY }, fetch, outDir, print: quiet });
  const lines = demo.results.flatMap(r => r.transcript);
  assert.equal(calls.length, lines.length);
  assert.deepEqual(calls.map(c => c.body.text), lines.map(l => l.text));
  for (const c of calls) {
    assert.match(c.url, /^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\/\w+\?output_format=mp3_44100_128$/);
    assert.equal(c.init.headers['xi-api-key'], KEY);
  }
  assert.deepEqual(readdirSync(outDir).sort(), ['1-priya.mp3', '2-marcus.mp3', '3-elena.mp3', '4-tom.mp3', '5-luis.mp3']);
  const priya = demo.results[0].transcript.length;
  assert.equal(readFileSync(join(outDir, '1-priya.mp3'), 'utf8'), 'mp3|'.repeat(priya));
});

test('the receptionist and the caller speak in different voices', async () => {
  const { fetch, calls } = fakeFetch();
  await runDemo({ env: { ELEVENLABS_API_KEY: KEY }, fetch, outDir: tempOut(), print: quiet });
  const voiceOf = c => c.url.split('/').at(-1).split('?')[0];
  const [greeting, firstCallerLine] = calls;
  assert.notEqual(voiceOf(greeting), voiceOf(firstCallerLine));
});

test('a refused key fails with the status, and never shows the key', async () => {
  const body = JSON.stringify({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } });
  const { fetch } = fakeFetch(() => new Response(body, { status: 401, statusText: 'Unauthorized' }));
  await assert.rejects(
    runDemo({ env: { ELEVENLABS_API_KEY: KEY }, fetch, outDir: tempOut(), print: quiet }),
    err => /401/.test(err.message) && /Invalid API key/.test(err.message) && !err.message.includes(KEY),
  );
});

test('npm run demo works from a fresh clone with no key', () => {
  const run = spawnSync(process.execPath, ['bin/demo.js'], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, ELEVENLABS_API_KEY: '' },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Juniper & Bone Grooming \(an invented business\)/);
  assert.match(run.stdout, /Call 5 of 5/);
  assert.match(run.stdout, /Bookings \(1\)/);
  assert.match(run.stdout, /no voice/i);
});

test('npm run call lets you type as the caller', () => {
  const input = ['I want to book a nail trim', 'the first one', 'Sam Lee', '312 555 0100', 'no thanks', ''].join('\n');
  const run = spawnSync(process.execPath, ['bin/call.js'], { cwd: ROOT, encoding: 'utf8', input });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /You're booked for a nail trim on Tuesday, January 5 at 2 PM/);
  assert.match(run.stdout, /Bye for now/);
  assert.match(run.stdout, /Bookings \(1\)/);
});
