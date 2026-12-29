import {useCallback, useEffect, useRef, useState} from 'react';
import {useI18n, withLocaleParam} from '../../i18n';

export type VoiceInputState = 'idle' | 'recording' | 'transcribing';

type UseVoiceInputOptions = {
  lang: string;
  unsupportedMessage: string;
  onTranscribed: (text: string) => void;
  onError?: (message: string) => void;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: {results?: ArrayLike<ArrayLike<{transcript?: string}>>}) => void) | null;
  onerror: ((ev: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const TARGET_SAMPLE_RATE = 16000;
const MAX_RECORD_SECONDS = 30;

function downsampleToInt16Pcm(chunks: Float32Array[], sourceRate: number): Uint8Array {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  if (totalSamples === 0) return new Uint8Array(0);

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const ratio = sourceRate > TARGET_SAMPLE_RATE ? sourceRate / TARGET_SAMPLE_RATE : 1;
  const outLength = Math.max(1, Math.floor(merged.length / ratio));
  const pcm = new Int16Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j += 1) {
      sum += merged[j]!;
    }
    const avg = Math.max(-1, Math.min(1, sum / (end - start)));
    pcm[i] = avg < 0 ? Math.round(avg * 0x8000) : Math.round(avg * 0x7fff);
  }
  return new Uint8Array(pcm.buffer);
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return window.btoa(parts.join(''));
}

export function useVoiceInput({
  lang,
  unsupportedMessage,
  onTranscribed,
  onError,
}: UseVoiceInputOptions) {
  const {locale, t} = useI18n();
  const [voiceState, setVoiceState] = useState<VoiceInputState>('idle');
  const onTranscribedRef = useRef(onTranscribed);
  const onErrorRef = useRef(onError);
  onTranscribedRef.current = onTranscribed;
  onErrorRef.current = onError;

  const mediaSessionRef = useRef<{
    stream: MediaStream;
    ctx: AudioContext;
    processor: ScriptProcessorNode;
    source: MediaStreamAudioSourceNode;
    chunks: Float32Array[];
    sampleRate: number;
    maxTimer: number;
  } | null>(null);

  const speechRecRef = useRef<{
    rec: BrowserSpeechRecognition;
    transcripts: string[];
  } | null>(null);

  const cleanupMedia = useCallback(() => {
    const s = mediaSessionRef.current;
    mediaSessionRef.current = null;
    if (!s) return null;
    window.clearTimeout(s.maxTimer);
    try {
      s.processor.disconnect();
      s.source.disconnect();
    } catch {}
    for (const track of s.stream.getTracks()) {
      try {
        track.stop();
      } catch {}
    }
    void s.ctx.close().catch(() => {});
    return s;
  }, []);

  const cancelVoice = useCallback(() => {
    cleanupMedia();
    if (speechRecRef.current) {
      try {
        speechRecRef.current.rec.abort();
      } catch {}
      speechRecRef.current = null;
    }
    setVoiceState('idle');
  }, [cleanupMedia]);

  useEffect(() => () => cancelVoice(), [cancelVoice]);

  const finishMediaRecording = useCallback(async () => {
    const captured = cleanupMedia();
    if (!captured) {
      setVoiceState('idle');
      return;
    }
    const outRate =
      captured.sampleRate > TARGET_SAMPLE_RATE ? TARGET_SAMPLE_RATE : captured.sampleRate;
    const pcmBytes = downsampleToInt16Pcm(captured.chunks, captured.sampleRate);
    if (pcmBytes.byteLength < 2) {
      setVoiceState('idle');
      return;
    }
    setVoiceState('transcribing');
    try {
      const resp = await window.fetch(withLocaleParam('./api/voice/transcribe', locale), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pcm16Base64: uint8ToBase64(pcmBytes),
          sampleRate: outRate,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || t('voiceTranscribeFailed'));
      }
      const clean = (data.text ?? '').trim();
      if (clean) {
        onTranscribedRef.current(clean);
      }
    } catch (err) {
      onErrorRef.current?.(
        err instanceof Error ? err.message : t('voiceTranscribeFailed'),
      );
    } finally {
      setVoiceState('idle');
    }
  }, [cleanupMedia, locale, t]);

  const toggleVoice = useCallback(async () => {
    if (voiceState === 'transcribing') return;

    if (voiceState === 'recording') {
      if (speechRecRef.current) {
        const active = speechRecRef.current;
        speechRecRef.current = null;
        try {
          active.rec.stop();
        } catch {}
        const text = active.transcripts.join(' ').trim();
        if (text) {
          onTranscribedRef.current(text);
        }
        setVoiceState('idle');
        return;
      }
      await finishMediaRecording();
      return;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
        : undefined;

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof AudioCtx === 'function'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            channelCount: 1,
          },
        });
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        const chunks: Float32Array[] = [];
        processor.onaudioprocess = (ev) => {
          const input = ev.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(input));
        };
        source.connect(processor);
        processor.connect(ctx.destination);
        const maxTimer = window.setTimeout(() => {
          void finishMediaRecording();
        }, MAX_RECORD_SECONDS * 1000);
        mediaSessionRef.current = {
          stream,
          ctx,
          processor,
          source,
          chunks,
          sampleRate: ctx.sampleRate || TARGET_SAMPLE_RATE,
          maxTimer,
        };
        setVoiceState('recording');
        return;
      } catch (err) {
        onErrorRef.current?.(
          err instanceof Error ? err.message : unsupportedMessage,
        );
        setVoiceState('idle');
        return;
      }
    }

    const SR =
      typeof window !== 'undefined'
        ? ((window as unknown as {
            SpeechRecognition?: new () => BrowserSpeechRecognition;
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }).SpeechRecognition ??
          (window as unknown as {
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }).webkitSpeechRecognition)
        : undefined;

    if (typeof SR === 'function') {
      const rec = new SR();
      rec.lang = lang;
      rec.interimResults = false;
      rec.continuous = true;
      const transcripts: string[] = [];
      rec.onresult = (ev) => {
        const resList = ev.results;
        if (!resList) return;
        for (let i = 0; i < resList.length; i += 1) {
          const alt = resList[i]?.[0];
          if (alt?.transcript) {
            transcripts.push(alt.transcript.trim());
          }
        }
      };
      rec.onerror = (ev) => {
        if (ev.error && ev.error !== 'aborted') {
          onErrorRef.current?.(String(ev.error));
        }
        speechRecRef.current = null;
        setVoiceState('idle');
      };
      speechRecRef.current = {rec, transcripts};
      setVoiceState('recording');
      rec.start();
      return;
    }

    onErrorRef.current?.(unsupportedMessage);
  }, [finishMediaRecording, lang, unsupportedMessage, voiceState]);

  return {voiceState, toggleVoice, cancelVoice};
}
