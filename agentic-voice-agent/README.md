## Agentic Voice Assistant

A drop-in voice assistant widget for the web. Users can speak or type questions, receive real-time answers sourced from the open web, and hear natural speech playback powered by the browser's speech synthesis.

### Features

- Voice capture powered by the Web Speech API with graceful fallback when unsupported.
- Live answer retrieval using DuckDuckGo Instant Answers.
- Spoken responses using `speechSynthesis`, including voice selection that follows the user locale.
- Conversation history with timestamps and optional source links.
- Embeddable widget component (`AgentWidget`) configurable with title, description, accent color, and locale.

### Local Development

```bash
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) and allow microphone access to start a conversation.

### Deploy

```bash
npm run build
npm run start   # sanity check (optional)
vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-bc4d3646
```

### Embed in Another App

```tsx
import AgentWidget from "@/components/AgentWidget";

export default function SupportBot() {
  return (
    <AgentWidget
      title="Support Copilot"
      description="Hands-free answers for your customers."
      accentColor="#0f766e"
      locale="en-US"
    />
  );
}
```

The widget manages its own state, microphone lifecycle, and API calls. When embedding into an existing Next.js or React SPA, ensure an API route is available at `/api/agent` (the included handler can be copied as-is) or proxy the request to a server of your choice.
