// app/api/study/route.ts
//
// 🎓 Study tab backend. The Study UI only ever calls this route; the Gemini
// API key lives in .env.local on the server and is never sent to the browser.
//
// POST { prompt | messages, image?, temperature? } → { text, model }
// GET  → { configured, model }  (status only — never the key)

import { NextResponse } from "next/server";
import {
  geminiGenerate,
  getGeminiModel,
  isGeminiConfigured,
  type GeminiImage,
  type GeminiMessage,
} from "@/lib/gemini-server";

export const dynamic = "force-dynamic";

interface StudyRequest {
  prompt?: string;
  messages?: GeminiMessage[];
  image?: GeminiImage;
  temperature?: number;
  maxOutputTokens?: number;
}

export async function GET() {
  return NextResponse.json({
    configured: isGeminiConfigured(),
    model: isGeminiConfigured() ? getGeminiModel() : null,
  });
}

export async function POST(req: Request) {
  try {
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "Gemini is not configured. Add GEMINI_API_KEY to .env.local (or Vercel: Project Settings → Environment Variables, then redeploy).",
        },
        { status: 503 },
      );
    }

    const body: StudyRequest = await req.json().catch(() => ({}));

    const messages: GeminiMessage[] =
      Array.isArray(body.messages) && body.messages.length > 0
        ? body.messages
        : body.prompt
          ? [{ role: "user", content: body.prompt }]
          : [];

    if (messages.length === 0 && !body.image) {
      return NextResponse.json(
        { error: "prompt or messages is required" },
        { status: 400 },
      );
    }

    const text = await geminiGenerate({
      messages,
      image: body.image,
      temperature: body.temperature ?? 0.4,
      maxOutputTokens: body.maxOutputTokens,
    });

    return NextResponse.json({ text, model: getGeminiModel() });
  } catch (error: any) {
    const message = error?.message || "Study generation failed";
    // Never leak the API key or full upstream payloads.
    // 503 is reserved for "Gemini not configured on this server" (see above);
    // upstream failures map to 429/502 so clients can retry instead of
    // mistaking them for a missing server key.
    const status = /Gemini error 429/.test(message)
      ? 429
      : /Gemini error [45]\d\d/.test(message)
        ? 502
        : 500;
    return NextResponse.json({ error: message.slice(0, 500) }, { status });
  }
}
