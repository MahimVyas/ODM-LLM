"use client";

import { useEffect, useRef, useState } from "react";
import { addLog } from "@/lib/feedback";

/**
 * Renders Mermaid source as an SVG. Mermaid is loaded lazily with a dynamic
 * import so it never bundles into the initial page load.
 */
export default function MermaidDiagram({ code }: { code: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code.trim()) return;
    let cancelled = false;

    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        if (cancelled) return;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "loose",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        });
        const id = `mermaid_${crypto.randomUUID().replace(/-/g, "")}`;
        const { svg } = await mermaid.render(id, code);
        if (cancelled) return;
        setError(null);
        if (containerRef.current) containerRef.current.innerHTML = svg;
      } catch (err: any) {
        if (cancelled) return;
        addLog("warn", "Mermaid render failed", err?.message || String(err));
        setError(err?.message?.split("\n")[0] || "Could not draw this diagram.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code]);

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20">
        <p className="text-xs font-bold text-red-400 mb-1">Diagram could not be drawn</p>
        <p className="text-[11px] text-red-300/80 leading-relaxed break-words">{error}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="mermaid-host [&_svg]:max-w-full [&_svg]:h-auto flex justify-center"
      style={{ minHeight: 80 }}
    />
  );
}
