import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const configs = await db.apiConfigs
      .orderBy("createdAt")
      .reverse()
      .toArray();

    // Never return raw API keys to the client; mask them
    const safeConfigs = configs.map((c) => ({
      ...c,
      apiKey: c.apiKey ? `••••••••` : "",
    }));

    return NextResponse.json({ configs: safeConfigs });
  } catch (error) {
    console.error("Failed to fetch API configs:", error);
    return NextResponse.json(
      { error: "Failed to fetch API configurations" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, provider, apiKey, model, baseUrl, isActive } = body;

    if (!name || !provider || !apiKey || !model) {
      return NextResponse.json(
        { error: "name, provider, apiKey and model are required" },
        { status: 400 },
      );
    }

    // If activating this config, deactivate all others
    if (isActive) {
      const all = await db.apiConfigs.toArray();
      await Promise.all(all.map((c) => db.apiConfigs.update(c.id, { isActive: false })));
    }

    const id = `api_${crypto.randomUUID()}`;
    const config = {
      id,
      name,
      provider,
      apiKey,
      model,
      baseUrl: baseUrl || undefined,
      isActive: isActive ?? false,
      createdAt: Date.now(),
    };

    await db.apiConfigs.add(config);

    return NextResponse.json(
      { config: { ...config, apiKey: "••••••••" } },
      { status: 201 },
    );
  } catch (error) {
    console.error("Failed to create API config:", error);
    return NextResponse.json(
      { error: "Failed to create API configuration" },
      { status: 500 },
    );
  }
}
