// lib/gemini-server.ts
//
// 🔐 SERVER-ONLY Google Gemini helpers.
//
// IMPORTANT: this module reads process.env.GEMINI_API_KEY. It must ONLY be
// imported from Route Handlers (server code). Importing it from a client
// component would bundle the secret into browser JavaScript.
//
// The key is sent to Google via the `x-goog-api-key` header instead of a
// `?key=` query parameter so it can never end up in URL logs or history.

const GEMINI_BASE = "https://generativelanguage.googleapis.com";

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

export function getGeminiModel(): string {
  return (process.env.GEMINI_MODEL || "").trim() || "gemini-3.8-flash";
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

export interface GeminiMessage {
  role: string;
  content: string;
}

export interface GeminiImage {
  /** Base64 payload WITHOUT the `data:...;base64,` prefix. */
  data: string;
  mimeType: string;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  thought?: boolean;
}

function buildRequestBody(
  messages: GeminiMessage[],
  image?: GeminiImage,
  temperature?: number,
  maxOutputTokens?: number,
): Record<string, unknown> {
  const systemText = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");

  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      // Gemini only accepts "user" and "model" roles.
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }] as GeminiPart[],
    }));

  if (image) {
    const part: GeminiPart = {
      inlineData: { mimeType: image.mimeType, data: image.data },
    };
    const last = contents[contents.length - 1];
    if (last && last.role === "user") last.parts.push(part);
    else contents.push({ role: "user", parts: [part] });
  }

  const body: Record<string, unknown> = { contents };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }

  const generationConfig: Record<string, unknown> = {};
  if (temperature !== undefined) generationConfig.temperature = temperature;
  if (maxOutputTokens) generationConfig.maxOutputTokens = maxOutputTokens;
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }
  return body;
}

function modelName(model: string): string {
  if (model.startsWith("gemini") || model.startsWith("models/")) return model;
  return `gemini-${model}`;
}

/** Pull the assistant text out of a Gemini response, skipping thinking parts. */
export function extractGeminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((p: GeminiPart) => p && !p.thought && typeof p.text === "string")
    .map((p: GeminiPart) => p.text)
    .join("");
}

function safeUpstreamError(status: number, raw: string): Error {
  let message = "";
  try {
    const parsed = JSON.parse(raw);
    message = parsed?.error?.message || "";
  } catch {
    /* not JSON */
  }
  if (!message) message = raw.slice(0, 300);
  return new Error(`Gemini error ${status}: ${message.slice(0, 400)}`);
}

/** Errors worth retrying: rate limits, overload and other transient 5xx. */
function isRetryable(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new Error("Aborted"));
      },
      { once: true },
    );
  });

/**
 * One-shot (non-streaming) Gemini generation. Returns the assistant text.
 * Retries transient failures (429/5xx — e.g. Google's "high demand" 503)
 * up to 3 attempts with exponential backoff before throwing.
 * Throws an Error with a human-readable message on failure.
 */
export async function geminiGenerate(opts: {
  messages: GeminiMessage[];
  image?: GeminiImage;
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error("Gemini is not configured on this server.");

  const url = `${GEMINI_BASE}/v1beta/models/${modelName(getGeminiModel())}:generateContent`;
  const body = JSON.stringify(
    buildRequestBody(opts.messages, opts.image, opts.temperature, opts.maxOutputTokens),
  );

  const MAX_ATTEMPTS = 4;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body,
        signal: opts.signal,
      });

      const raw = await response.text();
      if (!response.ok) {
        const err = safeUpstreamError(response.status, raw);
        if (!isRetryable(response.status) || attempt === MAX_ATTEMPTS) throw err;
        lastError = err;
        // Backoff: rate limits wait out the quota window (8-12s), other
        // transient errors use exponential backoff + jitter (1s, 2s, 4s).
        const waitMs =
          response.status === 429
            ? 8000 + Math.random() * 4000
            : 1000 * 2 ** (attempt - 1) + Math.random() * 400;
        await sleep(waitMs, opts.signal);
        continue;
      }

      let data: any;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("Gemini returned an unreadable response.");
      }
      return finalizeGenerate(data);
    } catch (e: any) {
      // Network blip or abort: aborts propagate, network errors retry.
      if (opts.signal?.aborted) throw e;
      if (e?.name === "AbortError") throw e;
      const msg = String(e?.message || e);
      if (attempt === MAX_ATTEMPTS || /Gemini is not configured|unreadable/.test(msg)) {
        throw e;
      }
      lastError = e;
      await sleep(1000 * 2 ** (attempt - 1) + Math.random() * 400, opts.signal);
    }
  }

  throw lastError || new Error("Gemini request failed.");
}

/** Extract the assistant text from a successful generateContent payload. */
function finalizeGenerate(data: any): string {

  const text = extractGeminiText(data);
  if (!text) {
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) throw new Error(`Gemini blocked the request: ${blockReason}`);
    throw new Error("Gemini returned an empty response.");
  }
  return text;
}

/**
 * Adapt a Gemini `streamGenerateContent?alt=sse` body into OpenAI-compatible
 * `data: {"choices":[{"delta":{"content":...}}]}` SSE so the existing chat
 * client can parse it unchanged. Thinking (`thought: true`) parts are dropped.
 */
export function geminiSseToOpenAI(
  source: ReadableStream<Uint8Array>,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  const emit = (line: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const json = JSON.parse(payload);
      const parts = json?.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts)) return;
      const text = parts
        .filter((p: GeminiPart) => p && !p.thought && typeof p.text === "string")
        .map((p: GeminiPart) => p.text)
        .join("");
      if (!text) return;
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text } }] })}\n\n`,
        ),
      );
    } catch {
      /* ignore malformed/partial events */
    }
  };

  const transform = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) emit(line, controller);
    },
    flush(controller) {
      if (buffer) emit(buffer, controller);
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
    },
  });

  return source.pipeThrough(transform);
}
