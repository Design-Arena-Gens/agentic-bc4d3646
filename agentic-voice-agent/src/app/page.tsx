import AgentWidget from "@/components/AgentWidget";

export default function Home() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-zinc-100 via-white to-zinc-200 p-6 font-sans dark:from-zinc-950 dark:via-zinc-950 dark:to-zinc-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(79,70,229,0.18),_transparent_55%)] dark:bg-[radial-gradient(circle_at_top,_rgba(124,58,237,0.25),_transparent_55%)]" />
      <main className="relative z-10 flex w-full max-w-5xl flex-col items-center gap-10">
        <div className="flex flex-col items-center gap-3 text-center text-zinc-700 dark:text-zinc-300">
          <span className="rounded-full border border-zinc-200 bg-white/70 px-4 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-zinc-500 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
            Voice-native AI
          </span>
          <h1 className="text-balance text-4xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-5xl">
            Ask out loud. Get rich answers with a friendly voice.
          </h1>
          <p className="max-w-2xl text-pretty text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
            Embed this drop-in widget into any web experience to offer
            conversational answers powered by live search and natural speech.
            Works with microphones, keyboards, and plays back responses using the
            browser speech engine.
          </p>
        </div>
        <AgentWidget />
      </main>
    </div>
  );
}
