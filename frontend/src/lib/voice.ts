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
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const supported =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "MediaRecorder" in window &&
    !!navigator.mediaDevices?.getUserMedia;

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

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
        recorderRef.current.stop();
      } else {
        stopTracks();
        setStatus("idle");
      }
      return;
    }

    setError(null);
    if (!supported) {
      setError("Microphone recording is unavailable in this browser. Try the Hinglish sample instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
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
        setError("Audio capture interrupted. Try the Hinglish sample or type directly.");
      };

      recorder.onstop = async () => {
        const blobType = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        recorderRef.current = null;
        stopTracks();

        if (blob.size < 128) {
          setStatus("idle");
          setError("No speech captured. Speak for 1–2 seconds or try the Hinglish sample.");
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

      recorder.start(250);
      setStatus("recording");
    } catch {
      stopTracks();
      setStatus("idle");
      setError("Microphone access denied or unavailable. Use the Hinglish sample below.");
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

  return { status, error, supported, startOrStop, runSample, clearError };
}
