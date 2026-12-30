import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCall } from '../src/receptionist.js';
import { createDesk } from '../src/desk.js';
import { loadBusiness, loadCallers } from '../src/data.js';
import { playCall } from '../src/run.js';

const business = loadBusiness();
const callers = Object.fromEntries(loadCallers().map(c => [c.id, c]));

function play(lines, desk = createDesk(business)) {
  const result = playCall(business, desk, lines);
  return { ...result, desk, types: result.outcomes.map(o => o.type) };
}

function talk(lines, desk = createDesk(business)) {
  const call = createCall(business, desk);
  const replies = lines.map(line => call.reply(line));
  return { call, desk, replies, last: replies.at(-1) };
}

test('the greeting says it is an AI and what it can do', () => {
  const { greeting } = createCall(business, createDesk(business));
  assert.match(greeting, /Juniper & Bone Grooming/);
  assert.match(greeting, /\bAI\b/);
  assert.match(greeting, /book/);
  assert.match(greeting, /message/);
});

test('Priya gets answers from the FAQ and nothing else happens', () => {
  const r = play(callers.priya.lines);
  assert.deepEqual(r.types, ['answered', 'answered']);
  assert.deepEqual(r.outcomes.map(o => o.faq), ['walk-ins', 'prices']);
  assert.equal(r.desk.bookings.length + r.desk.messages.length + r.desk.handoffs.length, 0);
});

test('Marcus books an open slot for a full groom', () => {
  const r = play(callers.marcus.lines);
  assert.deepEqual(r.types, ['booked']);
  const [booking] = r.desk.bookings;
  assert.equal(booking.slot.id, 'wed-1000');
  assert.equal(booking.service, 'full groom');
  assert.equal(booking.name, 'Marcus Bell');
  assert.equal(booking.phone, '(312) 555-0142');
});

test('Elena leaves a message with her name, number and reason', () => {
  const r = play(callers.elena.lines);
  assert.deepEqual(r.types, ['message']);
  const [message] = r.desk.messages;
  assert.equal(message.name, 'Elena Ruiz');
  assert.equal(message.phone, '(773) 555-0119');
  assert.match(message.reason, /^Biscuit had a red patch/);
});

test('Tom is told the truth about AI, offered help once, then put through', () => {
  const r = play(callers.tom.lines);
  assert.match(r.transcript[2].text, /^Yes\. I'm an AI/);
  assert.match(r.transcript[4].text, /try first\?$/);
  assert.deepEqual(r.types, ['handoff']);
  assert.equal(r.desk.handoffs[0].reason, 'asked for a person');
  assert.match(r.desk.handoffs[0].summary, /^Asked for a person\./);
});

test('Luis asks something outside the FAQ, so a person takes it', () => {
  const r = play(callers.luis.lines);
  assert.deepEqual(r.types, ['handoff']);
  assert.match(r.transcript.at(-1).text, /won't guess/);
  assert.equal(r.desk.handoffs[0].reason, 'no approved answer');
  assert.match(r.desk.handoffs[0].summary, /"Do you offer teeth cleaning for dogs\?"/);
});

test('every FAQ reply contains the approved answer word for word', () => {
  const answers = Object.fromEntries(business.faq.map(e => [e.id, e.answer]));
  let seen = 0;
  for (const c of Object.values(callers)) {
    for (const line of play(c.lines).transcript) {
      if (!line.faq) continue;
      seen++;
      assert.ok(line.text.startsWith(answers[line.faq]), line.text);
    }
  }
  assert.ok(seen >= 2);
});

test('a hand-off summary lists what was already answered', () => {
  const r = play(['What are your hours?', 'Can you dye my dog blue?']);
  assert.match(r.desk.handoffs[0].summary, /Already answered: Hours\.$/);
});

test('a second request for a person is put through without another offer', () => {
  const { last, desk } = talk(['Can I speak to a person?', 'Sure, how much is a nail trim?', 'Thanks. Now put me through to a human please.']);
  assert.equal(last.ended, true);
  assert.equal(desk.handoffs.length, 1);
});

test('saying yes to the offer keeps the call with the receptionist', () => {
  const { replies, desk } = talk(['Can I speak to a person?', 'Sure, go ahead.']);
  assert.match(replies[1].say, /What can I help with\?/);
  assert.equal(replies[1].ended, false);
  assert.equal(desk.handoffs.length, 0);
});

test('booking asks which service when the caller does not say', () => {
  const { replies } = talk(['Can I book an appointment?', 'Just a bath please.']);
  assert.match(replies[0].say, /nail trim, a bath and brush, or a full groom\?/);
  assert.match(replies[1].say, /^For a bath and brush, I have/);
});

test('booking offers only open slots, at most three', () => {
  const desk = createDesk(business);
  desk.book({ slotId: 'tue-1400', service: 'nail trim', name: 'Someone Else', phone: '(312) 555-0101' });
  const { replies } = talk(['I want to book a bath.'], desk);
  assert.doesNotMatch(replies[0].say, /Tuesday/);
  assert.match(replies[0].say, /Wednesday, January 6 at 10 AM, Thursday, January 7 at 9 AM, or Thursday, January 7 at 1 PM/);
});

test('booking asks again when the slot choice is unclear', () => {
  const desk = createDesk(business);
  desk.book({ slotId: 'tue-1400', service: 'nail trim', name: 'Someone Else', phone: '(312) 555-0101' });
  // Two of the three offered times are on Thursday.
  const { replies } = talk(['Book a bath please.', 'Thursday.', 'The second one.'], desk);
  assert.match(replies[1].say, /^Sorry, which one/);
  assert.match(replies[2].say, /Thursday, January 7 at 9 AM\. What name/);
});

test('booking asks again for a number without an area code', () => {
  const { replies, desk } = talk(['Book a bath please.', 'The first one.', 'Sam Lee', '555-0100', '312-555-0100']);
  assert.match(replies[3].say, /10-digit/);
  assert.match(replies[4].say, /^You're booked/);
  assert.equal(desk.bookings[0].phone, '(312) 555-0100');
});

test('when no offered time works, it takes a message instead', () => {
  const { replies, desk } = talk(['Book a full groom.', 'None of those work for me.', 'Ana Diaz', '312 555 0177']);
  assert.match(replies[1].say, /take a message/);
  assert.match(replies[3].say, /call you back at \(312\) 555-0177/);
  assert.equal(desk.messages[0].reason, 'Wants a full groom. None of the offered times worked.');
});

test('when nothing is open, it takes a message instead', () => {
  const desk = createDesk(business);
  for (const s of business.slots) desk.book({ slotId: s.id, service: 'bath and brush', name: 'Full Day', phone: '(312) 555-0102' });
  const { replies } = talk(['I want to book a nail trim.'], desk);
  assert.match(replies[0].say, /no open times/);
  assert.match(replies[0].say, /What's your name\?$/);
});

test('a reply after the call ended is refused', () => {
  const { call } = talk(['Do you offer teeth cleaning?']);
  assert.throws(() => call.reply('Hello?'), /ended/);
});
