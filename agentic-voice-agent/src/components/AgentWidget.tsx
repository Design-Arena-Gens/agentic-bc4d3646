"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";

type ConversationTurn = {
  id: string;
  question: string;
  answer: string;
  sourceUrl?: string;
  createdAt: string;
};

type AgentWidgetProps = {
  title?: string;
  description?: string;
  accentColor?: string;
  locale?: string;
};

const generateId = () => Math.random().toString(36).slice(2, 10);

const SUPPORTED_SPEECH_RECOGNITION_EVENTS = [
  "onaudiostart",
  "onaudioend",
  "onend",
  "onerror",
  "onresult",
  "onnomatch",
  "onsoundstart",
  "onsoundend",
  "onspeechend",
  "onstart",
] as const;

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onaudiostart: null | (() => void);
  onaudioend: null | (() => void);
  onend: null | (() => void);
  onerror:
    | null
    | ((event: { error: string; message?: string; type?: string }) => void);
  onresult:
    | null
    | ((event: {
        results: ArrayLike<{
          isFinal?: boolean;
          [index: number]: { transcript: string };
        }>;
      }) => void);
  onnomatch: null | (() => void);
  onsoundstart: null | (() => void);
  onsoundend: null | (() => void);
  onspeechend: null | (() => void);
  onstart: null | (() => void);
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const withAlpha = (color: string, alpha: number) => {
  const normalized = color.trim();
  const safeAlpha = clamp(alpha, 0, 1);

  if (normalized.startsWith("#")) {
    let hex = normalized.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((char) => char + char)
        .join("");
    }
    if (hex.length === 6 || hex.length === 8) {
      const base = hex.slice(0, 6);
      const alphaHex = Math.round(safeAlpha * 255)
        .toString(16)
        .padStart(2, "0");
      return `#${base}${alphaHex}`;
    }
    return normalized;
  }

  const rgbMatch = normalized.match(
    /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i,
  );

  if (rgbMatch) {
    const r = clamp(parseFloat(rgbMatch[1]), 0, 255);
    const g = clamp(parseFloat(rgbMatch[2]), 0, 255);
    const b = clamp(parseFloat(rgbMatch[3]), 0, 255);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(2)})`;
  }

  return normalized;
};

const getSpeechRecognition = (): SpeechRecognitionConstructor | null => {
  if (typeof window === "undefined") {
    return null;
  }
  const SpeechRecognition =
    (window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
    }).SpeechRecognition ||
    (window as unknown as {
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    }).webkitSpeechRecognition;

  if (!SpeechRecognition) {
    return null;
  }

  return SpeechRecognition;
};

const getSpeechSynthesis = () => {
  if (typeof window === "undefined") {
    return null;
  }
  return window.speechSynthesis ?? null;
};

const useStableCallback = <Args extends unknown[], Return>(
  fn: (...args: Args) => Return,
) => {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  }, [fn]);

  return useCallback((...args: Args) => ref.current(...args), []);
};

export function AgentWidget({
  title = "Agentic Voice Assistant",
  description = "Ask anything and hear the answer in seconds.",
  accentColor = "#4f46e5",
  locale = "en-US",
}: AgentWidgetProps) {
  const [isMicSupported, setIsMicSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ConversationTurn[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSynthesisRef = useRef<SpeechSynthesis | null>(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    const factory = getSpeechRecognition();
    setIsMicSupported(Boolean(factory));
    speechSynthesisRef.current = getSpeechSynthesis();
  }, []);

  const stopSpeaking = useStableCallback(() => {
    const synth = speechSynthesisRef.current ?? getSpeechSynthesis();
    if (!synth) return;
    synth.cancel();
    setIsSpeaking(false);
  });

  const speak = useStableCallback(
    (text: string, voiceLocale: string = locale) => {
      const synth = speechSynthesisRef.current ?? getSpeechSynthesis();
      if (!synth) return;

      if (synth.speaking) {
        synth.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceLocale;
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      const preferredVoice =
        synth
          .getVoices()
          .find(
            (voice) =>
              voice.lang?.toLowerCase() === voiceLocale.toLowerCase() &&
              voice.name.toLowerCase().includes("female"),
          ) ||
        synth.getVoices().find((voice) =>
          voice.lang?.toLowerCase().startsWith(
            voiceLocale.toLowerCase().split("-")[0] ?? voiceLocale.toLowerCase(),
          ),
        );
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      setIsSpeaking(true);
      synth.speak(utterance);
    },
  );

  const resetRecognitionHandlers = useStableCallback(() => {
    SUPPORTED_SPEECH_RECOGNITION_EVENTS.forEach((eventName) => {
      if (recognitionRef.current) {
        (recognitionRef.current as unknown as Record<string, unknown>)[
          eventName
        ] = null;
      }
    });
  });

  const stopListening = useStableCallback(() => {
    if (!recognitionRef.current) return;
    recognitionRef.current.stop();
    resetRecognitionHandlers();
    setIsListening(false);
    transcriptRef.current = "";
    recognitionRef.current = null;
  });

  const runAgent = useStableCallback(
    async (prompt: string, options?: { speakBack?: boolean }) => {
      setIsThinking(true);
      setError(null);

      try {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        });

        if (!response.ok) {
          throw new Error(
            `Agent request failed with status ${response.status}`,
          );
        }

        const payload = (await response.json()) as {
          answer: string;
          prompt: string;
          sourceUrl?: string;
        };

        setHistory((prev) => [
          {
            id: generateId(),
            question: prompt,
            answer: payload.answer,
            sourceUrl: payload.sourceUrl,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);

        if (options?.speakBack !== false) {
          speak(payload.answer);
        }

        setTranscript("");
        setInputValue("");
      } catch (err) {
        console.error(err);
        setError(
          err instanceof Error
            ? err.message
            : "Unexpected error while contacting the agent.",
        );
      } finally {
        setIsThinking(false);
      }
    },
  );

  const handleManualAsk = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const prompt = inputValue.trim();
      if (!prompt || isThinking) {
        return;
      }
      stopSpeaking();
      await runAgent(prompt);
    },
    [inputValue, isThinking, runAgent, stopSpeaking],
  );

  const handleStartListening = useCallback(() => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      setIsMicSupported(false);
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    stopSpeaking();

    if (isListening) {
      stopListening();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = locale;
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setTranscript("");
      transcriptRef.current = "";
      setIsListening(true);
      setError(null);
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error", event);
      stopListening();
      setError(
        event?.message ??
          "Microphone error. Please check permissions and try again.",
      );
    };

    recognition.onresult = (event) => {
      const results = Array.from(event.results);
      const finalTranscript = results
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();

      setTranscript(finalTranscript);
      transcriptRef.current = finalTranscript;
    };

    recognition.onend = async () => {
      const question = transcriptRef.current.trim();
      transcriptRef.current = "";
      stopListening();
      if (!question) {
        return;
      }
      await runAgent(question);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [isListening, locale, runAgent, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const statusLabel = useMemo(() => {
    if (isThinking) return "Thinking...";
    if (isListening) return "Listening...";
    if (isSpeaking) return "Speaking...";
    return "Ready";
  }, [isListening, isSpeaking, isThinking]);

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 rounded-3xl border border-zinc-200 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/80">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {title}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
      </header>

      <section className="flex flex-col gap-4 rounded-2xl border border-dashed border-zinc-200 bg-white/60 p-6 dark:border-zinc-700 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
            Status: {statusLabel}
          </span>
          <span
            className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-zinc-500"
            style={{
              backgroundColor: withAlpha(accentColor, 0.12),
              color: accentColor,
            }}
          >
            <span
              className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            Agent live
          </span>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-5 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-200">
          <div className="flex items-center justify-between">
            <span className="font-medium text-zinc-900 dark:text-zinc-50">
              Voice capture
            </span>
            {isMicSupported ? (
              <span className="text-xs text-zinc-500">
                {isListening ? "Recording..." : "Tap to speak"}
              </span>
            ) : (
              <span className="text-xs font-medium text-amber-500">
                Microphone not supported in this browser
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleStartListening}
            disabled={!isMicSupported || isThinking}
            className="group flex h-16 items-center justify-center rounded-2xl border border-zinc-200 bg-white transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
            style={{
              borderColor: isListening ? accentColor : undefined,
              boxShadow: isListening
                ? `0 0 0 4px ${withAlpha(accentColor, 0.16)}, 0 10px 30px -15px ${withAlpha(accentColor, 0.5)}`
                : undefined,
            }}
          >
            <div
              className="flex items-center gap-3 text-base font-medium text-zinc-700 dark:text-zinc-200"
              style={{ color: isListening ? accentColor : undefined }}
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full border border-current transition group-hover:scale-105"
                style={{ backgroundColor: withAlpha(accentColor, 0.1) }}
              >
                <span
                  className="h-3 w-3 rounded-full transition-all"
                  style={{
                    backgroundColor: accentColor,
                    boxShadow: isListening
                      ? `0 0 0 6px ${withAlpha(accentColor, 0.4)}`
                      : "none",
                  }}
                />
              </span>
              {isListening ? "Listening..." : "Hold to ask"}
            </div>
          </button>
          {transcript ? (
            <p className="rounded-xl bg-white/80 p-4 text-sm text-zinc-700 shadow-sm dark:bg-zinc-900/60 dark:text-zinc-100">
              &quot;{transcript}&quot;
            </p>
          ) : null}
        </div>

        <form
          className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/80 p-5 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/70"
          onSubmit={handleManualAsk}
        >
          <label
            htmlFor="agent-question"
            className="text-sm font-medium text-zinc-700 dark:text-zinc-200"
          >
            Or type your question
          </label>
          <div className="flex items-center gap-3">
            <input
              id="agent-question"
              className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 outline-none transition focus:border-transparent focus:ring-4 focus:ring-[color:var(--accent-glow)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              placeholder="How can the agent help you today?"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              disabled={isThinking}
              style={
                {
                  "--accent-glow": withAlpha(accentColor, 0.4),
                } as CSSProperties
              }
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isThinking}
              className="h-12 rounded-xl px-5 text-sm font-semibold text-white transition-all hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
              style={{ backgroundColor: accentColor }}
            >
              {isThinking ? "Thinking..." : "Ask"}
            </button>
          </div>
        </form>
      </section>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-600 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Conversation history
          </h2>
          {history.length > 0 ? (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              Clear
            </button>
          ) : null}
        </div>
        {history.length ? (
          <ul className="flex flex-col gap-3">
            {history.map((turn) => (
              <li
                key={turn.id}
                className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white/80 p-5 text-sm text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300"
              >
                <div className="flex justify-between text-xs uppercase tracking-[0.2em] text-zinc-500">
                  <span>Question</span>
                  <time dateTime={turn.createdAt}>
                    {new Date(turn.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  {turn.question}
                </p>
                <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-zinc-500">
                  <span>Answer</span>
                  {turn.sourceUrl ? (
                    <a
                      href={turn.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[color:var(--accent-link)] transition hover:underline"
                      style={{ color: accentColor }}
                    >
                      Source
                    </a>
                  ) : null}
                </div>
                <p className="whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-200">
                  {turn.answer}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-zinc-200 bg-white/50 p-5 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
            No conversations yet. Ask something to get started.
          </div>
        )}
      </section>
    </div>
  );
}

export default AgentWidget;
