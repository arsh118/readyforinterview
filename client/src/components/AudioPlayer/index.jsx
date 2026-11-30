import { useCallback, useEffect, useRef, useState } from 'react';
import './index.css';

const chooseSpeechVoice = (voices) => {
  const englishVoices = voices.filter((voice) => /^en([-_]|$)/i.test(voice.lang));
  const preferredNames = [
    'samantha',
    'ava',
    'allison',
    'karen',
    'susan',
    'jenny',
    'aria',
    'google us english',
  ];

  for (const preferredName of preferredNames) {
    const voice = englishVoices.find((item) =>
      item.name.toLowerCase().includes(preferredName)
    );
    if (voice) return voice;
  }

  return (
    englishVoices.find((voice) => /united states|\bus\b/i.test(voice.lang)) ||
    englishVoices[0] ||
    voices[0] ||
    null
  );
};

const loadSpeechVoices = async (synthesis) => {
  const availableVoices = synthesis.getVoices();
  if (availableVoices.length) return availableVoices;

  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      synthesis.removeEventListener?.('voiceschanged', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, 750);
    synthesis.addEventListener?.('voiceschanged', finish, { once: true });
  });

  return synthesis.getVoices();
};

function AudioPlayer({ audioBase64, text, autoPlay = true, onEnded, onGenerateAudio }) {
  const onEndedRef = useRef(onEnded);
  const onGenerateAudioRef = useRef(onGenerateAudio);
  const fallbackSpeechRef = useRef(null);
  const inputRef = useRef({ audioBase64, text });
  const generatedAudioRef = useRef(null);
  const generationRequestRef = useRef(null);
  const generationEpochRef = useRef(0);
  const failedEpochRef = useRef(null);
  const [generatedAudio, setGeneratedAudio] = useState(null);
  const [playbackStatus, setPlaybackStatus] = useState('loading');
  const playableAudio = generatedAudio || audioBase64;

  useEffect(() => {
    onEndedRef.current = onEnded;
    onGenerateAudioRef.current = onGenerateAudio;
  }, [onEnded, onGenerateAudio]);

  useEffect(() => {
    if (
      inputRef.current.audioBase64 === audioBase64 &&
      inputRef.current.text === text
    ) {
      return;
    }

    inputRef.current = { audioBase64, text };
    generationEpochRef.current += 1;
    generatedAudioRef.current = null;
    generationRequestRef.current = null;
    failedEpochRef.current = null;
    setGeneratedAudio(null);
    setPlaybackStatus('loading');
  }, [audioBase64, text]);

  const requestAudio = useCallback(
    async (force = false) => {
      if (!force && generatedAudioRef.current) return generatedAudioRef.current;
      if (!force && audioBase64) return audioBase64;

      const generate = onGenerateAudioRef.current;
      if (!text || !generate) throw new Error('No voice service is available.');

      if (!generationRequestRef.current) {
        const requestEpoch = generationEpochRef.current;
        generationRequestRef.current = Promise.resolve()
          .then(() => generate(text))
          .then((audio) => {
            if (!audio) throw new Error('Voice service returned no audio.');
            if (requestEpoch === generationEpochRef.current) {
              generatedAudioRef.current = audio;
              setGeneratedAudio(audio);
            }
            return audio;
          })
          .finally(() => {
            if (requestEpoch === generationEpochRef.current) {
              generationRequestRef.current = null;
            }
          });
      }

      return generationRequestRef.current;
    },
    [audioBase64, text]
  );

  useEffect(() => {
    let disposed = false;
    let playbackFinished = false;
    let regenerationStarted = false;
    let fallbackSpeechStarted = false;
    let audio = null;
    let objectUrl = null;
    let speechUtterance = null;

    const finishPlayback = (status = 'finished') => {
      if (disposed || playbackFinished) return;
      playbackFinished = true;
      audio?.pause();
      setPlaybackStatus(status);
      onEndedRef.current?.();
    };

    const speakWithSystemVoice = async () => {
      if (disposed || fallbackSpeechStarted) return;
      if (!text || !('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
        finishPlayback('text');
        return;
      }

      fallbackSpeechStarted = true;
      playbackFinished = false;
      audio?.pause();
      setPlaybackStatus('generating');

      try {
        const synthesis = window.speechSynthesis;
        synthesis.cancel();
        const voice = chooseSpeechVoice(await loadSpeechVoices(synthesis));
        if (disposed) return;

        speechUtterance = new window.SpeechSynthesisUtterance(text);
        speechUtterance.lang = voice?.lang || 'en-US';
        speechUtterance.rate = 0.96;
        speechUtterance.pitch = 1;
        speechUtterance.volume = 1;
        if (voice) speechUtterance.voice = voice;
        speechUtterance.onstart = () => {
          if (!disposed && !playbackFinished) setPlaybackStatus('speaking');
        };
        speechUtterance.onend = () => finishPlayback();
        speechUtterance.onerror = (event) =>
          finishPlayback(event.error === 'not-allowed' ? 'blocked' : 'text');
        synthesis.speak(speechUtterance);
      } catch {
        finishPlayback('text');
      }
    };
    fallbackSpeechRef.current = speakWithSystemVoice;

    const regenerateAudio = async () => {
      if (disposed || regenerationStarted) return;
      if (generatedAudio || !text || !onGenerateAudio) {
        speakWithSystemVoice();
        return;
      }

      regenerationStarted = true;
      setPlaybackStatus('generating');
      try {
        await requestAudio(true);
      } catch (error) {
        console.warn(
          'Natalie audio regeneration failed:',
          error?.response?.data?.message || error?.message || 'Unknown error'
        );
        speakWithSystemVoice();
      }
    };

    const playAudio = () => {
      if (disposed || !audio) return;
      playbackFinished = false;
      try {
        audio.currentTime = 0;
        const playPromise = audio.play();
        if (playPromise?.then) {
          playPromise
            .then(() => {
              if (!disposed && !playbackFinished) {
                setPlaybackStatus('speaking');
              }
            })
            .catch(() => {
              speakWithSystemVoice();
            });
        }
      } catch {
        speakWithSystemVoice();
      }
    };

    if (playableAudio) {
      try {
        const dataUrlMatch = playableAudio.match(
          /^data:([^;,]+);base64,([\s\S]*)$/i
        );
        const encodedAudio = dataUrlMatch ? dataUrlMatch[2] : playableAudio;
        const audioMimeType = dataUrlMatch?.[1] || 'audio/mpeg';
        const binaryString = window.atob(encodedAudio);
        const bytes = new Uint8Array(binaryString.length);
        for (let index = 0; index < binaryString.length; index += 1) {
          bytes[index] = binaryString.charCodeAt(index);
        }

        if (bytes.length === 0) throw new Error('Audio response was empty.');

        objectUrl = URL.createObjectURL(
          new Blob([bytes], { type: audioMimeType })
        );
        audio = new Audio(objectUrl);
        audio.preload = 'auto';
        audio.loop = false;
        audio.muted = false;
        audio.volume = 1;
        audio.onplay = () => {
          if (!disposed && !playbackFinished) {
            setPlaybackStatus('speaking');
          }
        };
        audio.onended = () => finishPlayback();
        audio.onerror = () => {
          if (generatedAudio) speakWithSystemVoice();
          else regenerateAudio();
        };
      } catch {
        if (generatedAudio) speakWithSystemVoice();
        else regenerateAudio();
      }
    }

    let playTimer = null;
    if (audio && autoPlay) {
      // Deferring playback by one tick lets React StrictMode's development
      // cleanup cancel its probe effect before sound starts.
      playTimer = window.setTimeout(playAudio, 0);
    } else if (!audio && playableAudio) {
      // A corrupt saved audio response gets regenerated above.
      if (!regenerationStarted && !generatedAudio) regenerateAudio();
    } else if (!audio && text && onGenerateAudio) {
      setPlaybackStatus('generating');
    } else if (!audio && text) {
      speakWithSystemVoice();
    } else if (!audio) {
      finishPlayback('unavailable');
    } else {
      setPlaybackStatus('ready');
    }

    return () => {
      disposed = true;
      if (playTimer !== null) window.clearTimeout(playTimer);
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      if (speechUtterance && 'speechSynthesis' in window) {
        speechUtterance.onstart = null;
        speechUtterance.onend = null;
        speechUtterance.onerror = null;
        window.speechSynthesis.cancel();
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [playableAudio, generatedAudio, autoPlay, onGenerateAudio, requestAudio, text]);

  useEffect(() => {
    if (!autoPlay || playableAudio || !text) return;
    if (!onGenerateAudio) {
      fallbackSpeechRef.current?.();
      return;
    }

    const requestEpoch = generationEpochRef.current;
    setPlaybackStatus('generating');
    requestAudio().catch((error) => {
      if (
        requestEpoch === generationEpochRef.current &&
        failedEpochRef.current !== requestEpoch
      ) {
        failedEpochRef.current = requestEpoch;
        console.warn(
          'Natalie audio generation failed:',
          error?.response?.data?.message || error?.message || 'Unknown error'
        );
        fallbackSpeechRef.current?.();
      }
    });
  }, [autoPlay, onGenerateAudio, playableAudio, requestAudio, text]);

  return (
    <div className="audio-player-controls" aria-live="polite">
      <span className="audio-player-status" role="status">
        {playbackStatus === 'speaking' && 'Natalie is speaking'}
        {playbackStatus === 'generating' && 'Preparing Natalie’s voice…'}
        {playbackStatus === 'blocked' &&
          'Your browser blocked audio. Allow sound for this site and reload.'}
        {playbackStatus === 'text' && text &&
          'Natalie’s response is available as text below.'}
        {playbackStatus === 'unavailable' && !text &&
          'Natalie’s voice could not be generated.'}
      </span>
    </div>
  );
}

export default AudioPlayer;
