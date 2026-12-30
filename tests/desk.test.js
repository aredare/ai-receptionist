import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesk, parsePhone, formatSlot } from '../src/desk.js';
import { loadBusiness } from '../src/data.js';

const business = loadBusiness();
const caller = { service: 'full groom', name: 'Sam Lee', phone: '(312) 555-0100' };

test('a booking takes its slot off the open list', () => {
  const desk = createDesk(business);
  assert.equal(desk.openSlots().length, business.slots.length);
  const booking = desk.book({ slotId: 'wed-1000', ...caller });
  assert.equal(booking.slot.id, 'wed-1000');
  assert.ok(!desk.openSlots().some(s => s.id === 'wed-1000'));
  assert.deepEqual(desk.bookings, [booking]);
});

test('a slot can be booked only while it is open', () => {
  const desk = createDesk(business);
  desk.book({ slotId: 'wed-1000', ...caller });
  assert.throws(() => desk.book({ slotId: 'wed-1000', ...caller }), /not open/);
  assert.throws(() => desk.book({ slotId: 'sun-0900', ...caller }), /not open/);
  assert.equal(desk.bookings.length, 1);
});

test('a booking needs a name and a full phone number', () => {
  const desk = createDesk(business);
  assert.throws(() => desk.book({ slotId: 'wed-1000', ...caller, name: ' ' }), /name/);
  assert.throws(() => desk.book({ slotId: 'wed-1000', ...caller, phone: '555-0100' }), /phone/);
  assert.equal(desk.openSlots().length, business.slots.length);
});

test('a message needs a name, a phone number and a reason', () => {
  const desk = createDesk(business);
  const full = { name: 'Elena Ruiz', phone: '773-555-0119', reason: 'Call me about Biscuit.' };
  assert.throws(() => desk.takeMessage({ ...full, name: '' }), /name/);
  assert.throws(() => desk.takeMessage({ ...full, phone: '' }), /phone/);
  assert.throws(() => desk.takeMessage({ ...full, reason: '  ' }), /reason/);
  assert.equal(desk.messages.length, 0);
  const message = desk.takeMessage(full);
  assert.equal(message.phone, '(773) 555-0119');
  assert.deepEqual(desk.messages, [message]);
});

test('a hand-off goes to the person the business named, with a summary', () => {
  const desk = createDesk(business);
  const handoff = desk.handOff({ reason: 'asked for a person', summary: 'Asked for a person.' });
  assert.equal(handoff.to, business.handoff.name);
  assert.deepEqual(desk.handoffs, [handoff]);
});

test('phone numbers need all ten digits', () => {
  assert.equal(parsePhone('312 555 0142'), '(312) 555-0142');
  assert.equal(parsePhone("It's 773-555-0119."), '(773) 555-0119');
  assert.equal(parsePhone('+1 (312) 555-0142'), '(312) 555-0142');
  assert.equal(parsePhone('555-0142'), null);
  assert.equal(parsePhone('no thanks'), null);
});

test('slots read the way a person would say them', () => {
  assert.equal(formatSlot({ start: '2027-01-06T10:00' }), 'Wednesday, January 6 at 10 AM');
  assert.equal(formatSlot({ start: '2027-01-05T14:00' }), 'Tuesday, January 5 at 2 PM');
  assert.equal(formatSlot({ start: '2027-01-05T14:30' }), 'Tuesday, January 5 at 2:30 PM');
});
