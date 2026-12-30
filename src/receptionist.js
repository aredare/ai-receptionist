// The receptionist's side of one call. It follows four rules:
//
// 1. Answer only from the approved FAQ, word for word.
// 2. Book only open slots, and take a message with a name, a number and a reason.
// 3. When the caller asks for a person, offer once to help, then put them through.
// 4. When it isn't sure, don't guess: put the caller through with a summary.
//
// With no keys, a keyword matcher decides what the caller wants. In a live call a
// language model makes that decision, and these rules and the desk's checks stay the same.

import { findAnswer } from './faq.js';
import { WEEKDAYS, formatSlot, parsePhone, slotTime } from './desk.js';
import { countMatches, hasAny, normalize } from './words.js';

const MAX_OFFERED = 3;
const ANYTHING_ELSE = 'Is there anything else I can help with?';

const ASKS_IF_AI = /\b(are you|is this|am i talking to|am i speaking to|am i speaking with) (a |an )?(real |actual )?(person|human|robot|bot|ai|machine|computer|recording)\b/;
const ASKS_FOR_MESSAGE = ['leave a message', 'take a message', 'message', 'call me back', 'call back', 'callback', 'get back to me'];
const ASKS_FOR_PERSON = ['person', 'human', 'someone', 'somebody', 'representative', 'operator', 'manager', 'staff',
  'speak to', 'speak with', 'talk to', 'put me through'];
const WANTS_BOOKING = ['book', 'booking', 'appointment', 'schedule', 'availability', 'available', 'opening', 'openings',
  'slot', 'slots', 'reserve'];
const SAYS_NO = ['no', 'nope', 'nah', "i'd rather", 'rather not'];
const SAYS_YES = ['yes', 'yeah', 'yep', 'sure', 'ok', 'okay', 'please', 'go ahead', 'alright'];
const SAYS_DONE = ['no', 'nope', 'nah', 'bye', 'goodbye', 'thanks', 'thank you', "that's all", "that's it", 'all set',
  "i'm good", 'nothing else', 'great', 'perfect'];
const NONE_WORK = ['none', 'neither', 'other times', 'another time', 'different time', "don't work", "doesn't work",
  "can't make", 'no good'];
const ORDINALS = [['first', '1st'], ['second', '2nd'], ['third', '3rd']];
const DAY_NAMES = WEEKDAYS.map(d => d.toLowerCase());

// "a", "a or b", "a, b, or c"
function listOr(items) {
  if (items.length < 3) return items.join(' or ');
  return `${items.slice(0, -1).join(', ')}, or ${items.at(-1)}`;
}

function extractName(text) {
  const name = String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .replace(/^(hi|hey|hello)\b[,.!]?\s*/i, '')
    .replace(/^(my name is|my name's|the name is|name's|this is|it's|it is|i'm|i am)\s+/i, '')
    .replace(/[^A-Za-z' -]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name.split(' ').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

// The hour a caller names: "at 10" is 10 AM, "2" or "2 pm" is 2 PM. Null if none.
function spokenHour(text) {
  const m = String(text).toLowerCase().match(/\b(\d{1,2})(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?/);
  if (!m) return null;
  let hour = Number(m[1]);
  const pm = m[2]?.startsWith('p') || (!m[2] && hour < 7);
  if (pm && hour < 12) hour += 12;
  return hour;
}

// The offered slot the caller picked, or null if their answer fits none or more than one.
function pickSlot(text, offered) {
  const ordinal = ORDINALS.findIndex(words => hasAny(text, words));
  if (ordinal >= 0) return offered[ordinal] ?? null;
  if (hasAny(text, ['last'])) return offered.at(-1);
  const day = DAY_NAMES.find(d => hasAny(text, [d]));
  const hour = spokenHour(text);
  if (!day && hour === null) return null;
  const fits = offered.filter(s => {
    const t = slotTime(s);
    return (!day || t.weekday.toLowerCase() === day) && (hour === null || t.hour === hour);
  });
  return fits.length === 1 ? fits[0] : null;
}

function findService(services, text) {
  let best = null;
  let bestScore = 0;
  for (const service of services) {
    const score = countMatches(text, service.keywords);
    if (score > bestScore) {
      best = service;
      bestScore = score;
    }
  }
  return best?.name ?? null;
}

export function createCall(business, desk) {
  const person = `${business.handoff.name} at ${business.handoff.role}`;
  const outcomes = [];
  const answered = [];
  let step = 'open';
  let offeredPerson = false;
  let ended = false;
  let draft = {};

  const greeting = `Thanks for calling ${business.name}. I'm the shop's AI receptionist. ` +
    'I can answer questions about our hours, prices and policies, book an appointment, or take a message.';

  const say = (text, extra = {}) => ({ say: text, ended, ...extra });
  const end = text => {
    ended = true;
    return say(text);
  };

  // ----- hand-offs -----

  function handOff(reason, summary) {
    const context = answered.length ? ` Already answered: ${answered.join(', ')}.` : '';
    outcomes.push({ type: 'handoff', handoff: desk.handOff({ reason, summary: summary + context }) });
  }

  function putThrough() {
    handOff('asked for a person', 'Asked for a person.');
    return end(`No problem. I'll put you through to ${person} now.`);
  }

  function notSure(text) {
    handOff('no approved answer', `Asked: "${text.trim()}" No approved answer.`);
    return end(`I don't have an approved answer for that, so I won't guess. I'll put you through to ${person}.`);
  }

  function askedForPerson() {
    if (offeredPerson) return putThrough();
    offeredPerson = true;
    step = 'offered';
    return say(`Of course. I can usually help faster than waiting for ${business.handoff.role}. Want me to try first?`);
  }

  // ----- bookings -----

  function startBooking(text) {
    draft = { service: findService(business.services, text) };
    if (draft.service) return offerSlots();
    step = 'book:service';
    return say(`Sure. Which would you like: ${listOr(business.services.map(s => `a ${s.name}`))}?`);
  }

  function offerSlots() {
    const open = desk.openSlots().slice(0, MAX_OFFERED);
    if (!open.length) {
      return startMessage(`Wants a ${draft.service}. No open times.`,
        "Sorry, I have no open times to offer right now. I'll take a message so the team can call you with a time. What's your name?");
    }
    draft.offered = open;
    step = 'book:slot';
    return say(`For a ${draft.service}, I have ${listOr(open.map(formatSlot))}. Which works best?`);
  }

  function chooseService(text) {
    const service = findService(business.services, text);
    if (!service) {
      if (hasAny(text, ASKS_FOR_PERSON)) return askedForPerson();
      return say(`Sorry, which would you like: ${listOr(business.services.map(s => `a ${s.name}`))}?`);
    }
    draft.service = service;
    return offerSlots();
  }

  function chooseSlot(text) {
    const slot = pickSlot(text, draft.offered);
    if (!slot) {
      if (hasAny(text, ASKS_FOR_PERSON)) return askedForPerson();
      if (hasAny(text, NONE_WORK)) {
        return startMessage(`Wants a ${draft.service}. None of the offered times worked.`,
          "No problem. I'll take a message so the team can call you about another time. What's your name?");
      }
      return say(`Sorry, which one works best: ${listOr(draft.offered.map(formatSlot))}?`);
    }
    draft.slot = slot;
    step = 'book:name';
    return say(`Great, that's ${formatSlot(slot)}. What name should I put the booking under?`);
  }

  function bookingName(text) {
    const name = extractName(text);
    if (!name) return say('Sorry, what name should I put the booking under?');
    draft.name = name;
    step = 'book:phone';
    return say(`Thanks, ${name.split(' ')[0]}. What's the best number for a reminder text?`);
  }

  function bookingPhone(text) {
    const phone = parsePhone(text);
    if (!phone) {
      if (hasAny(text, ASKS_FOR_PERSON)) return askedForPerson();
      return say("Sorry, I need the full 10-digit number, with the area code. What's the best number?");
    }
    const booking = desk.book({ slotId: draft.slot.id, service: draft.service, name: draft.name, phone });
    outcomes.push({ type: 'booked', booking });
    step = 'open';
    return say(`You're booked for a ${booking.service} on ${formatSlot(booking.slot)}. ` +
      `We'll text a reminder to ${booking.phone}. ${ANYTHING_ELSE}`);
  }

  // ----- messages -----

  function startMessage(reason, opening = "Sure, I can take a message for the team. What's your name?") {
    draft = { reason };
    step = 'msg:name';
    return say(opening);
  }

  function messageName(text) {
    const name = extractName(text);
    if (!name) return say("Sorry, what's your name?");
    draft.name = name;
    step = 'msg:phone';
    return say(`Thanks, ${name.split(' ')[0]}. What's the best number to call you back?`);
  }

  function messagePhone(text) {
    const phone = parsePhone(text);
    if (!phone) {
      if (hasAny(text, ASKS_FOR_PERSON)) return askedForPerson();
      return say("Sorry, I need the full 10-digit number, with the area code. What's the best number to call you back?");
    }
    draft.phone = phone;
    if (draft.reason) return saveMessage();
    step = 'msg:reason';
    return say('And what would you like me to pass on?');
  }

  function messageReason(text) {
    if (!text.trim()) return say('Sorry, what would you like me to pass on?');
    draft.reason = text.trim();
    return saveMessage();
  }

  function saveMessage() {
    const message = desk.takeMessage(draft);
    outcomes.push({ type: 'message', message });
    step = 'open';
    return say(`Got it. I'll pass that on, and the team will call you back at ${message.phone}. ${ANYTHING_ELSE}`);
  }

  // ----- an open question -----

  function open(text) {
    if (!normalize(text).trim()) return say("Sorry, I didn't catch that. What can I help with?");
    if (ASKS_IF_AI.test(normalize(text))) {
      return say(`Yes. I'm an AI receptionist for ${business.name}. I can put you through to a person at any time.`);
    }
    if (hasAny(text, ASKS_FOR_MESSAGE)) return startMessage();
    if (hasAny(text, ASKS_FOR_PERSON)) return askedForPerson();

    const entry = findAnswer(business.faq, text);
    const answerScore = entry ? countMatches(text, entry.keywords) : 0;
    if (countMatches(text, WANTS_BOOKING) > answerScore) return startBooking(text);
    if (entry) {
      answered.push(entry.topic);
      outcomes.push({ type: 'answered', faq: entry.id });
      return say(`${entry.answer} ${ANYTHING_ELSE}`, { faq: entry.id });
    }

    if (hasAny(text, SAYS_DONE)) return end(`Thanks for calling ${business.name}. Bye for now.`);
    if (hasAny(text, SAYS_YES)) return say('Great. What can I help with?');
    return notSure(text);
  }

  // After the one offer to help: "no" or another request for a person puts them through.
  function afterOffer(text) {
    step = 'open';
    if (hasAny(text, ASKS_FOR_PERSON) || hasAny(text, SAYS_NO)) return putThrough();
    return open(text);
  }

  const STEPS = {
    open,
    offered: afterOffer,
    'book:service': chooseService,
    'book:slot': chooseSlot,
    'book:name': bookingName,
    'book:phone': bookingPhone,
    'msg:name': messageName,
    'msg:phone': messagePhone,
    'msg:reason': messageReason,
  };

  function reply(text) {
    if (ended) throw new Error('The call has ended.');
    return STEPS[step](String(text ?? ''));
  }

  return {
    greeting,
    reply,
    outcomes,
    get ended() {
      return ended;
    },
  };
}
