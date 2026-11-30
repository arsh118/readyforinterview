import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const MURF_BASE_URL = 'https://global.api.murf.ai/v1/speech/stream';
const MURF_VOICE_ID = 'en-US-natalie';
const MURF_LOCALE = 'en-US';
const GEMINI_TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const execFileAsync = promisify(execFile);

let geminiUnavailableUntil = 0;
let murfUnavailable = false;

const retryDelayFrom = (message, retryAfterHeader) => {
  const headerSeconds = Number(retryAfterHeader);
  if (Number.isFinite(headerSeconds) && headerSeconds > 0) {
    return headerSeconds * 1000;
  }

  const match = message.match(
    /retry in\s+(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?/i
  );
  if (match) {
    const delay =
      (Number(match[1] || 0) * 3600 +
        Number(match[2] || 0) * 60 +
        Number(match[3] || 0)) *
      1000;
    if (delay > 0) return delay;
  }

  return 60 * 60 * 1000;
};

const createMurfPayload = (text) => ({
  text,
  voiceId: MURF_VOICE_ID,
  model: 'falcon-2.1',
  locale: MURF_LOCALE,
  sampleRate: 24000,
  format: 'MP3',
});

const generateGeminiAudio = async (text) => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const response = await fetch(GEMINI_TTS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, friendly, clear American English. Speak naturally at a confident conversational pace.',
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: 'Kore' }],
      },
    }),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    result = {};
  }
  if (!response.ok) {
    const error = new Error(
      result.error?.message || `Gemini TTS request failed (${response.status}).`
    );
    error.statusCode = response.status;
    error.retryAfterMs = retryDelayFrom(
      error.message,
      response.headers.get('retry-after')
    );
    throw error;
  }

  const audioParts = (result.steps || [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content || [])
    .filter((part) => part.type === 'audio' && part.data);
  const audioPart = audioParts.at(-1);
  const audioBase64 = result.output_audio?.data || audioPart?.data;
  if (!audioBase64) {
    throw new Error('Gemini TTS returned no audio data.');
  }

  const mimeType = result.output_audio?.mime_type || audioPart?.mime_type || 'audio/wav';
  return `data:${mimeType};base64,${audioBase64}`;
};

const generateMurfAudio = async (text) => {
  if (!process.env.MURF_API_KEY) {
    throw new Error('MURF_API_KEY is not configured.');
  }

  const response = await fetch(MURF_BASE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.MURF_API_KEY,
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify(createMurfPayload(`[pause 1s] ${text}`)),
  });

  if (!response.ok) {
    const errorText = await response.text();
    const error = new Error(
      `Murf TTS request failed (${response.status})${errorText ? `: ${errorText.slice(0, 160)}` : ''}`
    );
    error.statusCode = response.status;
    throw error;
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error('Murf TTS returned empty audio.');
  }

  return `data:audio/mpeg;base64,${Buffer.from(arrayBuffer).toString('base64')}`;
};

const generateMacOSAudio = async (text) => {
  if (process.platform !== 'darwin') {
    throw new Error('No local speech engine is available on this platform.');
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), 'natalie-tts-'));
  const aiffPath = path.join(workDir, 'voice.aiff');
  const wavPath = path.join(workDir, 'voice.wav');

  try {
    await execFileAsync(
      '/usr/bin/say',
      ['-v', 'Samantha', '-r', '180', '-o', aiffPath, text],
      { timeout: 25000, maxBuffer: 1024 * 1024 }
    );
    await execFileAsync(
      '/usr/bin/afconvert',
      ['-f', 'WAVE', '-d', 'LEI16@24000', aiffPath, wavPath],
      { timeout: 15000, maxBuffer: 1024 * 1024 }
    );

    const audio = await readFile(wavPath);
    if (audio.length <= 44 || audio.toString('ascii', 0, 4) !== 'RIFF') {
      throw new Error('macOS speech returned invalid WAV audio.');
    }

    return `data:audio/wav;base64,${audio.toString('base64')}`;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
};

export const streamAudio = async (text, res) => {
  try {
    const payload = createMurfPayload(text);

    const headers = {
      'Content-Type': 'application/json',
      'api-key': process.env.MURF_API_KEY,
    };

    const response = await fetch(MURF_BASE_URL, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Murf API Error:', errorText);
      throw new Error(`Murf API failed with status ${response.status}`);
    }

    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Transfer-Encoding', 'chunked');

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const base64Chunk = Buffer.from(value).toString('base64');
      res.write(base64Chunk + '\n');
    }

    res.end();
  } catch (error) {
    console.error('Murf Service Error:', error.message);
    if (res.headersSent) {
      res.end();
      return;
    }
    throw new Error('Voice generation service is currently unavailable.');
  }
};

export const generateAudio = async (text) => {
  if (!text?.trim()) return null;

  if (Date.now() >= geminiUnavailableUntil) {
    try {
      return await generateGeminiAudio(text);
    } catch (error) {
      const cooldown = error.statusCode === 429
        ? error.retryAfterMs
        : 60 * 1000;
      geminiUnavailableUntil = Date.now() + cooldown;
      console.warn(
        `Gemini TTS unavailable for ${Math.ceil(cooldown / 60000)} minute(s): ${error.message}`
      );
    }
  }

  if (!murfUnavailable) {
    try {
      return await generateMurfAudio(text);
    } catch (error) {
      if (error.statusCode === 401 || error.statusCode === 403) {
        murfUnavailable = true;
      }
      console.warn(`Murf TTS unavailable: ${error.message}`);
    }
  }

  try {
    return await generateMacOSAudio(text);
  } catch (error) {
    console.warn(`Local Natalie voice unavailable: ${error.message}`);
    return null;
  }
};
