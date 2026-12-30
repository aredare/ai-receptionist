import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCall } from './receptionist.js';
import { createDesk, formatSlot } from './desk.js';
import { loadBusiness, loadCallers } from './data.js';
import { RECEPTIONIST_VOICE, synthesize } from './voice.js';

const DEFAULT_OUT = fileURLToPath(new URL('../out', import.meta.url));

// Plays one scripted caller through the receptionist. It throws if the script and the
// conversation drift apart, so a changed rule can't quietly break a sample call.
export function playCall(business, desk, lines) {
  const call = createCall(business, desk);
  const transcript = [{ who: 'receptionist', text: call.greeting }];
  for (const [i, line] of lines.entries()) {
    if (call.ended) throw new Error(`The call ended before line ${i + 1}: "${line}"`);
    transcript.push({ who: 'caller', text: line });
    const { say, faq } = call.reply(line);
    transcript.push({ who: 'receptionist', text: say, ...(faq && { faq }) });
  }
  if (!call.ended) throw new Error('The caller ran out of lines before the call ended.');
  return { transcript, outcomes: call.outcomes };
}

export function describeOutcomes(business, outcomes) {
  const topic = id => business.faq.find(e => e.id === id).topic;
  const answered = outcomes.filter(o => o.type === 'answered').map(o => topic(o.faq));
  const parts = answered.length ? [`Answered from the FAQ (${answered.join(', ')})`] : [];
  for (const o of outcomes) {
    if (o.type === 'booked') parts.push(`Booked a ${o.booking.service}, ${formatSlot(o.booking.slot)}`);
    if (o.type === 'message') parts.push('Took a message for the team');
    if (o.type === 'handoff') parts.push(`Handed to ${o.handoff.to} (${o.handoff.reason})`);
  }
  return parts.join('; ') || 'Nothing to follow up';
}

export function formatLine(business, line) {
  if (line.who === 'caller') return `Caller:       ${line.text}`;
  const source = line.faq ? `  [FAQ: ${business.faq.find(e => e.id === line.faq).topic}]` : '';
  return `Receptionist: ${line.text}${source}`;
}

// What the owner finds at the end of the day.
export function printDesk(desk, print) {
  print('What the shop sees after these calls');
  print(`  Bookings (${desk.bookings.length})`);
  for (const b of desk.bookings) print(`    ${formatSlot(b.slot)}: ${b.service} for ${b.name}, ${b.phone}`);
  print(`  Messages (${desk.messages.length})`);
  for (const m of desk.messages) print(`    ${m.name}, ${m.phone}: "${m.reason}"`);
  print(`  Handed to a person (${desk.handoffs.length})`);
  for (const h of desk.handoffs) print(`    To ${h.to}: ${h.summary}`);
}

// Plays every sample caller and prints the transcripts. With an ElevenLabs key it also saves
// each call as an MP3, the receptionist and the caller in different voices.
export async function runDemo({ env = process.env, fetch = globalThis.fetch, outDir = DEFAULT_OUT, print = console.log } = {}) {
  const business = loadBusiness();
  const callers = loadCallers();
  const desk = createDesk(business);

  print(`${business.name} (an invented business): ${callers.length} sample callers`);
  const results = callers.map((caller, i) => {
    const result = playCall(business, desk, caller.lines);
    print('');
    print(`--- Call ${i + 1} of ${callers.length}: ${caller.name}. ${caller.about} ---`);
    for (const line of result.transcript) print(formatLine(business, line));
    print(`Outcome: ${describeOutcomes(business, result.outcomes)}`);
    return { caller, ...result };
  });
  print('');
  printDesk(desk, print);
  print('');

  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    print('No voice: set ELEVENLABS_API_KEY to also save each call as an MP3 in out/.');
    return { results, desk, files: [] };
  }

  mkdirSync(outDir, { recursive: true });
  const files = [];
  for (const [i, result] of results.entries()) {
    const audio = [];
    for (const line of result.transcript) {
      const voice = line.who === 'caller' ? result.caller.voice : RECEPTIONIST_VOICE;
      audio.push(await synthesize(line.text, voice, { apiKey, fetch }));
    }
    const file = join(outDir, `${i + 1}-${result.caller.id}.mp3`);
    writeFileSync(file, Buffer.concat(audio));
    files.push(file);
    print(`Saved ${relative(process.cwd(), file)}`);
  }
  return { results, desk, files };
}
