// Text-to-speech through ElevenLabs. Used only when ELEVENLABS_API_KEY is set.

const API = 'https://api.elevenlabs.io/v1/text-to-speech';
const MODEL = 'eleven_multilingual_v2';
const FORMAT = 'mp3_44100_128';

// ElevenLabs premade voices, available on every account.
export const VOICES = {
  sarah: { id: 'EXAVITQu4vr4xnSDxMaL', about: 'American female' },
  lily: { id: 'pFZP5JQG7iQjIQuC4Bku', about: 'British female' },
  brian: { id: 'nPczCjzI2devNBz1zQrb', about: 'American male' },
  george: { id: 'JBFqnCBsd6RMkjVDRZzb', about: 'British male' },
};

export const RECEPTIONIST_VOICE = 'sarah';

// One line of speech as MP3 bytes.
export async function synthesize(text, voice, { apiKey, fetch }) {
  const res = await fetch(`${API}/${VOICES[voice].id}?output_format=${FORMAT}`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: MODEL }),
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs text-to-speech failed (${res.status} ${res.statusText}): ${await errorDetail(res)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function errorDetail(res) {
  const body = await res.text();
  try {
    const { detail } = JSON.parse(body);
    return detail?.message ?? detail?.status ?? body;
  } catch {
    return body.slice(0, 200);
  }
}
