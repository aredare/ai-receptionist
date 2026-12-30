# AI Receptionist

> Status: a working text demo with sample callers, plus optional ElevenLabs voice recordings of those calls. Live phone calls through an ElevenLabs agent and a Twilio number are planned, not built.

A voice AI receptionist for a small business. It answers the phone, answers common questions from the business's own FAQ, books appointments and takes messages. It passes anything else to a person.

> The demo business, Juniper & Bone Grooming, is invented. So are its staff, prices, open times and callers. Its phone numbers use the 555-01xx range set aside for fiction, and its web address ends in `.example`.

## Who it's for

Owners of small service businesses, such as groomers, salons and clinics, who miss calls while they work.

## Run it

You need Node 22 or later. There is nothing to install, and you need no accounts or keys. Each of these commands runs the same in PowerShell and Git Bash.

To play the five sample callers:

```bash
npm run demo
```

To type as the caller yourself:

```bash
npm run call
```

To run the tests:

```bash
npm test
```

`npm run demo` prints each call, then the bookings, messages and hand-offs that the shop would find at the end of the day. Without a key it makes no network calls and writes no files.

## What the sample calls show

| Caller | What they want | How the call ends |
|---|---|---|
| Priya | Walk-ins and prices | Answered from the FAQ |
| Marcus | A full groom | Booked into an open slot |
| Elena | To report a rash on her dog | A message with her name, number and reason |
| Tom | To know if it's a robot, then a person | Told it's an AI, offered help once, then put through |
| Luis | Teeth cleaning, which the FAQ doesn't cover | Put through to a person, with a summary |

## How the receptionist decides

The receptionist follows four rules:

1. It answers only from the approved FAQ, word for word.
2. It books only open slots. A booking needs a name and a 10-digit phone number. A message needs a name, a number and a reason.
3. If the caller asks for a person, it offers once to help. If they still want a person, it puts them through.
4. If it isn't sure what the caller wants, it doesn't guess. It puts them through with a summary of the call.

It says it's an AI in its greeting, and again whenever a caller asks.

The desk, in `src/desk.js`, enforces rule 2 on its own. It refuses a booking for a slot that isn't open, and it refuses a message without a name, a full number and a reason.

Without keys, a keyword matcher works out what the caller wants. It stands in for a language model, so it understands only fairly plain requests. The rules and the desk's checks don't depend on it.

## Hear the calls (optional)

With an ElevenLabs API key, `npm run demo` also saves each sample call as an MP3 in `out/`. The receptionist and the caller speak in different ElevenLabs voices. Each run sends all 39 lines of the five calls to ElevenLabs, about 2,900 characters, which uses your account's credits.

Set the key for this terminal, then run `npm run demo`.

```powershell
$env:ELEVENLABS_API_KEY = "your-key"
```

```bash
export ELEVENLABS_API_KEY="your-key"
```

You can also copy `.env.example` to `.env` and put the key there. Git ignores `.env`. If the key is set in both places, the terminal's value wins.

ElevenLabs' free plan doesn't allow commercial use. Use a paid plan for anything you show to customers.

`npm run call` stays text only, with or without a key.

## Change the business

Everything about the shop is in `data/business.json`:

- the FAQ answers, and the keywords that find each one
- the services
- the open times
- the person that calls go to

The sample callers are in `data/callers.json`. If you change a rule or a caller's lines, `npm test` names the call that no longer ends the way it should.

## Project layout

| Path | What it does |
|---|---|
| `data/business.json` | The invented shop |
| `data/callers.json` | The invented sample callers |
| `src/receptionist.js` | One call: the greeting, the four rules, and the steps for a booking or a message |
| `src/desk.js` | Bookings, messages and hand-offs, each with its own checks |
| `src/faq.js`, `src/words.js` | The keyword matcher |
| `src/voice.js` | ElevenLabs text-to-speech, used only with a key |
| `src/run.js` | Plays the sample callers and prints what the shop sees |
| `bin/demo.js`, `bin/call.js` | The `npm run demo` and `npm run call` commands |

## What's built and what's planned

Built:

- The receptionist's rules, run against five sample callers
- A typed call, where you play the caller
- MP3 recordings of the sample calls through ElevenLabs, when a key is set

Planned, not built:

- An ElevenLabs agent that takes live calls. It would answer from the same FAQ and use the desk's booking, message and hand-off actions as its tools.
- A Twilio phone number, connected through ElevenLabs' built-in Twilio integration
- Live hand-offs to a real phone number, through ElevenLabs' transfer tool
- A real calendar. Today every open slot fits any service, whatever its length.
- Text messages that confirm a booking

Live calls will need a paid ElevenLabs plan and a Twilio account with a phone number.

## Stack

Node.js 22 with no dependencies, ElevenLabs for voice, and a Twilio phone number (planned)

## License

MIT. See [LICENSE](LICENSE).
