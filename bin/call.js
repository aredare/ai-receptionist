// npm run call: you type as the caller. Text only, no keys, no network.
import { createInterface } from 'node:readline';
import { createCall } from '../src/receptionist.js';
import { createDesk } from '../src/desk.js';
import { loadBusiness } from '../src/data.js';
import { printDesk } from '../src/run.js';

const business = loadBusiness();
const desk = createDesk(business);
const call = createCall(business, desk);

console.log(`${business.name} (an invented business). You are the caller. Press Ctrl+C to hang up.`);
console.log('');
console.log(`Receptionist: ${call.greeting}`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
rl.setPrompt('You: ');
rl.prompt();
for await (const line of rl) {
  const { say, ended } = call.reply(line);
  console.log(`Receptionist: ${say}`);
  if (ended) break;
  rl.prompt();
}
rl.close();

console.log('');
printDesk(desk, console.log);
