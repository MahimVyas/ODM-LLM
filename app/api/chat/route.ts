import { NextResponse } from "next/server";
import {
  getGeminiApiKey,
  getGeminiModel,
  isGeminiConfigured,
  geminiSseToOpenAI,
} from "@/lib/gemini-server";

type ProviderType = "openai" | "anthropic" | "google" | "groq" | "custom";

interface ChatRequest {
  provider: ProviderType;
  /** Optional for Google: when empty the server uses GEMINI_API_KEY. */
  apiKey?: string;
  model: string;
  baseUrl?: string;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  stream?: boolean;
}

function getProviderBaseUrl(provider: ProviderType, baseUrl?: string): string {
  if (baseUrl) return baseUrl.replace(/\/$/, "");

  switch (provider) {
    case "openai":
      return "https://api.openai.com";
    case "groq":
      return "https://api.groq.com";
    case "anthropic":
      return "https://api.anthropic.com";
    case "google":
      return "https://generativelanguage.googleapis.com";
    case "custom":
      return "";
    default:
      return "https://api.openai.com";
  }
}

function buildOpenAICompatibleRequest(
  provider: ProviderType,
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>,
  temperature?: number,
  stream: boolean = false,
  baseUrl?: string,
): {
  url: string;
  headers: Record<string, string>;
  body: unknown;
} {
  const base = getProviderBaseUrl(provider, baseUrl);
  const url = `${base}/v1/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  const body: Record<string, unknown> = {
    model,
    messages,
    stream,
  };

  if (temperature !== undefined) {
    body.temperature = temperature;
  }

  return { url, headers, body };
}

function buildAnthropicRequest(
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>,
  temperature?: number,
  stream: boolean = false,
  baseUrl?: string,
): {
  url: string;
  headers: Record<string, string>;
  body: unknown;
} {
  const base = getProviderBaseUrl("anthropic", baseUrl);
  const url = `${base}/v1/messages`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
  };

  // Separate system messages from regular messages
  const systemMessages = messages.filter((m) => m.role === "system");
  const regularMessages = messages.filter((m) => m.role !== "system");

  const body: Record<string, unknown> = {
    model,
    max_tokens: 4096,
    messages: regularMessages.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    })),
    stream,
  };

  if (systemMessages.length > 0) {
    body.system = systemMessages.map((m) => m.content).join("\n\n");
  }

  if (temperature !== undefined) {
    body.temperature = temperature;
  }

  return { url, headers, body };
}

function buildGoogleRequest(
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>,
  temperature?: number,
  stream: boolean = false,
  baseUrl?: string,
): {
  url: string;
  headers: Record<string, string>;
  body: {
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    generationConfig: Record<string, unknown>;
  };
} {
  const base = getProviderBaseUrl("google", baseUrl);
  // Use the model directly; if it doesn't include a prefix, assume gemini
  const modelName = model.startsWith("gemini") || model.startsWith("models/")
    ? model
    : `gemini-${model}`;
  // Streaming uses the SSE endpoint; non-streaming uses generateContent.
  // The key travels in a header — never in the URL — so it cannot leak
  // into request logs, proxies or browser history.
  const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
  const url = `${base}/v1beta/models/${modelName}:${action}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  };

  // Google uses "user" and "model" roles
  const body: {
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    generationConfig: Record<string, unknown>;
  } = {
    contents: messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    generationConfig: {},
  };

  if (temperature !== undefined) {
    body.generationConfig.temperature = temperature;
  }

  return { url, headers, body };
}

/**
 * Retry transient upstream failures (429/5xx — e.g. Google's "high demand"
 * 503) up to 3 attempts with exponential backoff before giving up.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 3,
): Promise<Response> {
  let lastResponse: Response | null = null;
  for (let i = 1; i <= attempts; i++) {
    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (e) {
      if (i === attempts) throw e;
      await new Promise((r) => setTimeout(r, 700 * 2 ** (i - 1)));
      continue;
    }
    const retryable =
      response.status === 429 ||
      response.status === 500 ||
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504;
    if (response.ok || !retryable || i === attempts) return response;
    lastResponse = response;
    await response.body?.cancel().catch(() => {});
    // Rate limits need a longer pause to ride out the quota window.
    const waitMs =
      response.status === 429
        ? 8000 + Math.random() * 4000
        : 700 * 2 ** (i - 1) + Math.random() * 300;
    await new Promise((r) => setTimeout(r, waitMs));
  }
  return lastResponse!;
}

function buildRequest(
  provider: ProviderType,
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>,
  temperature?: number,
  stream: boolean = false,
  baseUrl?: string,
) {
  switch (provider) {
    case "anthropic":
      return buildAnthropicRequest(apiKey, model, messages, temperature, stream, baseUrl);
    case "google":
      return buildGoogleRequest(apiKey, model, messages, temperature, stream, baseUrl);
    case "openai":
    case "groq":
    case "custom":
    default:
      return buildOpenAICompatibleRequest(
        provider,
        apiKey,
        model,
        messages,
        temperature,
        stream,
        baseUrl,
      );
  }
}

export async function POST(req: Request) {
  try {
    const body: ChatRequest = await req.json();
    const { provider, baseUrl, messages, temperature, stream } = body;
    let { apiKey, model } = body;

    if (!provider || !messages?.length) {
      return NextResponse.json(
        { error: "provider and messages are required" },
        { status: 400 },
      );
    }

    // ☁️ Built-in Gemini: the client sends an empty key on purpose, and the
    // server fills in GEMINI_API_KEY from .env.local. The secret never
    // reaches the browser.
    if (provider === "google") {
      if (!apiKey?.trim()) {
        if (!isGeminiConfigured()) {
          return NextResponse.json(
            {
              error:
                "No API key supplied and GEMINI_API_KEY is not set on the server.",
            },
            { status: 401 },
          );
        }
        apiKey = getGeminiApiKey();
      }
      if (!model?.trim()) model = getGeminiModel();
    }

    if (!apiKey?.trim() || !model?.trim()) {
      return NextResponse.json(
        { error: "provider, apiKey, model and messages are required" },
        { status: 400 },
      );
    }

    const { url, headers, body: requestBody } = buildRequest(
      provider as ProviderType,
      apiKey,
      model,
      messages,
      temperature,
      stream ?? false,
      baseUrl,
    );

    const upstreamResponse = await fetchWithRetry(url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!upstreamResponse.ok) {
      const errorText = await upstreamResponse.text();
      console.error(`Upstream provider error (${upstreamResponse.status}):`, errorText.slice(0, 300));
      return NextResponse.json(
        { error: `Provider error: ${upstreamResponse.status}` },
        { status: upstreamResponse.status },
      );
    }

    // If the upstream response is a stream, pipe it back
    const contentType = upstreamResponse.headers.get("content-type") || "";
    if (stream && contentType.includes("text/event-stream")) {
      // Gemini's SSE events are reshaped into OpenAI-style deltas so the
      // client can parse every provider with one code path.
      const out =
        provider === "google" && upstreamResponse.body
          ? geminiSseToOpenAI(upstreamResponse.body)
          : upstreamResponse.body;
      return new NextResponse(out, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // Non-streaming: parse and return JSON
    const data = await upstreamResponse.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Chat proxy error:", error);
    return NextResponse.json(
      { error: "Failed to proxy chat request" },
      { status: 500 },
    );
  }
}
