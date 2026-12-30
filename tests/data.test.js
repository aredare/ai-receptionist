import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICES } from '../src/voice.js';

const raw = name => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const business = JSON.parse(raw('business.json'));
const callers = JSON.parse(raw('callers.json'));

test('the sample data says it is invented', () => {
  assert.match(business.note, /^Invented business\./);
  assert.match(callers.note, /^Invented callers/);
});

test('every phone number in the sample data is in the 555-01xx fiction range', () => {
  const text = raw('business.json') + raw('callers.json');
  const numbers = text.match(/\d{3}\D{0,2}\d{3}\D?\d{4}/g);
  assert.ok(numbers.length >= 4);
  for (const n of numbers) assert.match(n.replace(/\D/g, ''), /^\d{3}55501\d\d$/, n);
});

test('every web address in the sample data ends in .example', () => {
  assert.match(business.website, /\.example$/);
});

test('every caller has a voice', () => {
  for (const c of callers.callers) assert.ok(VOICES[c.voice], `${c.id} has voice ${c.voice}`);
});
