// Shared Hinglish voice recording + JSON fallback hook for Composer, New Plant Modal, and Shop-Floor Voice Log.
import { useCallback, useEffect, useRef, useState } from "react";
import { parseHinglishText, transcribeVoiceAudio, type VoiceTranscribeResult } from "./os";

export type VoiceStatus = "idle" | "recording" | "transcribing";

function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export function useHinglishRecorder({
  mode,
  onResult,
}: {
  mode: "setup" | "shopfloor";
  onResult: (result: VoiceTranscribeResult) => void;
}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const meterTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peakLevelRef = useRef<number>(0);
  const meterActiveRef = useRef<boolean>(false);
  const startedAtRef = useRef<number>(0);
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const supported =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "MediaRecorder" in window &&
    !!navigator.mediaDevices?.getUserMedia;

  const stopMeter = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopTracks = useCallback(() => {
    stopMeter();
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, [stopMeter]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          /* ignore cleanup stop error */
        }
      }
      stopTracks();
    };
  }, [stopTracks]);

  const startOrStop = useCallback(async () => {
    if (status === "transcribing") return;
    if (status === "recording") {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          if (typeof recorderRef.current.requestData === "function") recorderRef.current.requestData();
        } catch {
          /* ignore optional requestData failure */
        }
        recorderRef.current.stop();
      } else {
        stopTracks();
        setStatus("idle");
      }
      return;
    }

    setError(null);
    if (!supported) {
      setError("Microphone capture requires Chrome/Edge/Safari on HTTPS or localhost.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      peakLevelRef.current = 0;
      meterActiveRef.current = false;
      startedAtRef.current = Date.now();

      // Measure real RMS mic energy so dead/muted input devices surface immediately instead of silent audio.
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);
          meterActiveRef.current = true;
          meterTimerRef.current = window.setInterval(() => {
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > peakLevelRef.current) peakLevelRef.current = rms;
            setAudioLevel(Math.min(1, rms * 5));
          }, 90);
        }
      } catch {
        meterActiveRef.current = false;
      }

      const mimeType = pickAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onerror = () => {
        stopTracks();
        recorderRef.current = null;
        setStatus("idle");
        setError("Audio capture interrupted. Check mic permissions or type your prompt.");
      };

      recorder.onstop = async () => {
        const durationMs = Date.now() - startedAtRef.current;
        const sawMeter = meterActiveRef.current;
        const peak = peakLevelRef.current;
        const blobType = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        recorderRef.current = null;
        stopTracks();

        if (durationMs < 350 || blob.size < 256) {
          setStatus("idle");
          setError("Recording too short. Hold/speak for 2–4 seconds before stopping.");
          return;
        }
        if (sawMeter && peak < 0.002) {
          setStatus("idle");
          setError("Microphone heard silence (0 audio signal). Check Windows/browser mic selection.");
          return;
        }

        setStatus("transcribing");
        try {
          const result = await transcribeVoiceAudio(blob, mode);
          onResultRef.current(result);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not transcribe voice brief.");
        } finally {
          setStatus("idle");
        }
      };

      recorder.start();
      setStatus("recording");
    } catch {
      stopTracks();
      setStatus("idle");
      setError("Microphone access denied or no input device detected.");
    }
  }, [mode, status, stopTracks, supported]);

  const runSample = useCallback(
    async (sampleText: string) => {
      if (status !== "idle") return;
      setError(null);
      setStatus("transcribing");
      try {
        const result = await parseHinglishText(sampleText, mode);
        onResultRef.current(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sample Hinglish parser unavailable.");
      } finally {
        setStatus("idle");
      }
    },
    [mode, status],
  );

  const clearError = useCallback(() => setError(null), []);

  return { status, error, audioLevel, supported, startOrStop, runSample, clearError };
}
