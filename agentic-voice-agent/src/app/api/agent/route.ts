import { NextResponse } from "next/server";

const DUCK_DUCK_GO_ENDPOINT = "https://api.duckduckgo.com/";

type DuckDuckGoResponse = {
  Abstract?: string;
  AbstractText?: string;
  AbstractSource?: string;
  AbstractURL?: string;
  Answer?: string;
  AnswerType?: string;
  Definition?: string;
  DefinitionSource?: string;
  DefinitionURL?: string;
  Heading?: string;
  Redirect?: string;
  RelatedTopics?: Array<
    | {
        FirstURL?: string;
        Icon?: { URL?: string };
        Result?: string;
        Text?: string;
      }
    | {
        Name?: string;
        Topics?: Array<{
          FirstURL?: string;
          Icon?: { URL?: string };
          Result?: string;
          Text?: string;
        }>;
      }
  >;
};

const sanitize = (value?: string | null) =>
  value ? value.replace(/<\/?[^>]+(>|$)/g, "").trim() : "";

const pickFromRelated = (payload: DuckDuckGoResponse, limit = 2) => {
  if (!Array.isArray(payload.RelatedTopics)) {
    return [];
  }

  const picks: { text: string; url?: string }[] = [];

  for (const topic of payload.RelatedTopics) {
    if ("Topics" in topic && Array.isArray(topic.Topics)) {
      for (const nested of topic.Topics) {
        const text = sanitize(nested.Text);
        if (text) {
          picks.push({ text, url: nested.FirstURL });
        }
        if (picks.length >= limit) break;
      }
    } else if (
      topic &&
      typeof topic === "object" &&
      "Text" in topic &&
      typeof topic.Text === "string"
    ) {
      const text = sanitize(topic.Text);
      if (text) {
        const url =
          "FirstURL" in topic && typeof topic.FirstURL === "string"
            ? topic.FirstURL
            : undefined;
        picks.push({ text, url });
      }
    }
    if (picks.length >= limit) break;
  }

  return picks;
};

const buildAnswer = (question: string, payload: DuckDuckGoResponse) => {
  const candidates = [
    sanitize(payload.Answer),
    sanitize(payload.AbstractText ?? payload.Abstract),
    sanitize(payload.Definition),
  ].filter(Boolean);

  const answer = candidates.find(Boolean);

  if (answer) {
    return {
      answer:
        answer.length > 480
          ? `${answer.slice(0, 470).trimEnd()}...`
          : answer,
      sourceUrl:
        payload.AbstractURL ||
        payload.Redirect ||
        (payload.RelatedTopics &&
          pickFromRelated(payload, 1)[0]?.url) ||
        payload.DefinitionURL ||
        undefined,
    };
  }

  const related = pickFromRelated(payload, 3);
  if (related.length) {
    const combined = related.map((item, index) => `${index + 1}. ${item.text}`).join("\n");
    return {
      answer: `I could not find a direct answer, but I discovered a few relevant facts:\n${combined}`,
      sourceUrl: related[0]?.url,
    };
  }

  return {
    answer: `I do not have a definitive answer to "${question}" yet. Try rephrasing with more specifics, or consult a specialized source.`,
  };
};

export async function POST(request: Request) {
  const { prompt } = (await request.json().catch(() => ({}))) as {
    prompt?: unknown;
  };

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json(
      { error: "Prompt is required." },
      { status: 400 },
    );
  }

  const trimmedPrompt = prompt.trim();

  try {
    const url = new URL(DUCK_DUCK_GO_ENDPOINT);
    url.searchParams.set("q", trimmedPrompt);
    url.searchParams.set("format", "json");
    url.searchParams.set("no_html", "1");
    url.searchParams.set("skip_disambig", "1");

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": "Agentic Voice Assistant/1.0 (+https://vercel.com/)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch answer: ${response.status}`);
    }

    const payload = (await response.json()) as DuckDuckGoResponse;

    const { answer, sourceUrl } = buildAnswer(trimmedPrompt, payload);

    const friendlyAnswer = answer.startsWith("I ")
      ? answer
      : `Here's what I found: ${answer}`;

    return NextResponse.json({
      prompt: trimmedPrompt,
      answer: friendlyAnswer,
      sourceUrl,
    });
  } catch (error) {
    console.error("[agent-route] error", error);
    return NextResponse.json(
      {
        prompt: trimmedPrompt,
        answer:
          "I ran into a connection hiccup while searching for the answer. Please try again in a moment.",
      },
      { status: 500 },
    );
  }
}
