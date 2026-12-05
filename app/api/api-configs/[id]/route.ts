import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: "Missing config id" }, { status: 400 });
    }

    await db.apiConfigs.delete(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete API config:", error);
    return NextResponse.json(
      { error: "Failed to delete API configuration" },
      { status: 500 },
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { name, provider, apiKey, model, baseUrl, isActive } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing config id" }, { status: 400 });
    }

    const existing = await db.apiConfigs.get(id);
    if (!existing) {
      return NextResponse.json({ error: "API config not found" }, { status: 404 });
    }

    // If activating this config, deactivate all others
    if (isActive) {
      const all = await db.apiConfigs.toArray();
      await Promise.all(all.map((c) => db.apiConfigs.update(c.id, { isActive: false })));
    }

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (provider !== undefined) updateData.provider = provider;
    if (apiKey !== undefined) updateData.apiKey = apiKey;
    if (model !== undefined) updateData.model = model;
    if (baseUrl !== undefined) updateData.baseUrl = baseUrl;
    if (isActive !== undefined) updateData.isActive = isActive;

    await db.apiConfigs.update(id, updateData);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update API config:", error);
    return NextResponse.json(
      { error: "Failed to update API configuration" },
      { status: 500 },
    );
  }
}
