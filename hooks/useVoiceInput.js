"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shared browser SpeechRecognition hook used by both Ask Doubt and Friend Chat composers.
 */
export function useVoiceInput(onFinalTranscript) {
  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const recognitionRef = useRef(null);
  const callbackRef = useRef(onFinalTranscript);

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let interim = "";
      let final = "";

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript + " ";
        } else {
          interim += transcript + " ";
        }
      }

      if (final && typeof callbackRef.current === "function") {
        callbackRef.current(final);
      }
      setLiveTranscript(interim);
    };

    recognition.onend = () => {
      setListening(false);
      setLiveTranscript("");
    };

    recognition.onerror = (e) => {
      const errType = e?.error || "";
      if (errType !== "no-speech" && errType !== "aborted") {
        console.error("Speech Recognition Error:", e);
      }
      setListening(false);
      setLiveTranscript("");
    };

    recognitionRef.current = recognition;
    return () => {
      try {
        recognition.abort();
      } catch {
        // ignore abort error during unmount
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) return;

    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setLiveTranscript("");
        setListening(true);
      } catch {
        setListening(false);
      }
    }
  };

  return { listening, liveTranscript, toggleListening };
}
