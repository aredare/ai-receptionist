import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findAnswer } from '../src/faq.js';
import { loadBusiness } from '../src/data.js';

const { faq } = loadBusiness();

const SAMPLES = {
  hours: 'Are you open on Sunday?',
  prices: 'How much does a bath cost?',
  'walk-ins': 'Do you take walk-ins?',
  vaccines: 'Does my dog need a rabies shot?',
  cancellations: 'What if I need to cancel?',
  cats: 'Can you groom my cat?',
  parking: 'Is there parking nearby?',
  duration: 'How long does a full groom take?',
};

test('every approved answer has a sample question that finds it', () => {
  assert.deepEqual(Object.keys(SAMPLES).sort(), faq.map(e => e.id).sort());
  for (const [id, question] of Object.entries(SAMPLES)) {
    assert.equal(findAnswer(faq, question)?.id, id, question);
  }
});

test('a question outside the FAQ finds nothing', () => {
  assert.equal(findAnswer(faq, 'Do you offer teeth cleaning?'), null);
});

test('keywords match whole words only', () => {
  // "catch" contains "cat", and "parked" contains "park".
  assert.equal(findAnswer(faq, 'Did you catch the game?'), null);
  assert.equal(findAnswer(faq, 'I parked the van'), null);
});
