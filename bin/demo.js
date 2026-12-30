// npm run demo: play the sample callers. With ELEVENLABS_API_KEY set, also save MP3s.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runDemo } from '../src/run.js';

// A .env file at the repo root can hold the key. A variable already set in the shell wins.
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

try {
  await runDemo();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
