import { useCallback, useEffect, useRef, useState } from "react";

const MAX_SECONDS = 120;

const pickMimeType = () => {
  if (typeof MediaRecorder === "undefined") return "";
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
};

const SpeechRecognitionImpl =
  typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;

export const voiceSupported = () =>
  typeof navigator !== "undefined" && !!navigator.mediaDevices && typeof MediaRecorder !== "undefined";

export const transcriptSupported = Boolean(SpeechRecognitionImpl);

// Records audio with MediaRecorder and, where the browser supports it,
// writes a live transcript with the built-in speech recognition.
export default function useVoiceRecorder({ onAutoStop } = {}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [liveText, setLiveText] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const finalTextRef = useRef("");
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const resolveRef = useRef(null);
  const autoStopRef = useRef(onAutoStop);
  autoStopRef.current = onAutoStop;

  const cleanup = useCallback(() => {
    clearInterval(timerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setRecording(false);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunksRef.current = [];
    recorder.ondataavailable = e => e.data && e.data.size && chunksRef.current.push(e.data);
    recorder.onstop = () => {
      const duration = (Date.now() - startedAtRef.current) / 1000;
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" });
      const transcript = finalTextRef.current.trim();
      cleanup();
      if (resolveRef.current) resolveRef.current({ blob, duration, transcript });
      resolveRef.current = null;
    };
    recorderRef.current = recorder;

    // live transcript (Chrome, Edge, Safari)
    finalTextRef.current = "";
    setLiveText("");
    if (SpeechRecognitionImpl) {
      try {
        const rec = new SpeechRecognitionImpl();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = navigator.language || "en-US";
        rec.onresult = event => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const r = event.results[i];
            if (r.isFinal) finalTextRef.current += r[0].transcript + " ";
            else interim += r[0].transcript;
          }
          setLiveText((finalTextRef.current + interim).trim());
        };
        // some browsers stop listening after a pause; restart while still recording
        rec.onend = () => {
          if (recorderRef.current && recorderRef.current.state === "recording") {
            try {
              rec.start();
            } catch (e) {}
          }
        };
        rec.onerror = () => {};
        rec.start();
        recognitionRef.current = rec;
      } catch (e) {
        recognitionRef.current = null;
      }
    }

    startedAtRef.current = Date.now();
    setSeconds(0);
    recorder.start(250);
    setRecording(true);
    timerRef.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS && autoStopRef.current) autoStopRef.current();
    }, 250);
  }, [cleanup]);

  // Stop and get { blob, duration, transcript }
  const stop = useCallback(
    () =>
      new Promise(resolve => {
        const recorder = recorderRef.current;
        if (!recorder || recorder.state === "inactive") return resolve(null);
        resolveRef.current = resolve;
        // give speech recognition a moment to deliver its last words
        if (recognitionRef.current) {
          try {
            recognitionRef.current.onend = null;
            recognitionRef.current.stop();
          } catch (e) {}
        }
        setTimeout(() => recorder.stop(), 400);
      }),
    []
  );

  const cancel = useCallback(() => {
    resolveRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    cleanup();
  }, [cleanup]);

  return { recording, seconds, liveText, start, stop, cancel, maxSeconds: MAX_SECONDS };
}
