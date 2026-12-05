import { NextResponse } from "next/server";

type ProviderType = "openai" | "anthropic" | "google" | "groq" | "custom";

interface ChatRequest {
  provider: ProviderType;
  apiKey: string;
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
  const url = `${base}/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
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

  if (stream) {
    body.generationConfig.candidateCount = 1;
  }

  return { url, headers, body };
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
    const { provider, apiKey, model, baseUrl, messages, temperature, stream } = body;

    if (!provider || !apiKey || !model || !messages?.length) {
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

    const upstreamResponse = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!upstreamResponse.ok) {
      const errorText = await upstreamResponse.text();
      console.error(`Upstream provider error (${upstreamResponse.status}):`, errorText);
      return NextResponse.json(
        { error: `Provider error: ${upstreamResponse.status}` },
        { status: upstreamResponse.status },
      );
    }

    // If the upstream response is a stream, pipe it back
    const contentType = upstreamResponse.headers.get("content-type") || "";
    if (stream && contentType.includes("text/event-stream")) {
      return new NextResponse(upstreamResponse.body, {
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
