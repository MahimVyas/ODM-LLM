"use client";

import { useEffect, useState } from "react";
import {
  X,
  Terminal,
  Info,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";
import { useFeedbackStore, type NoticeItem } from "@/lib/feedback";

function NoticeToast({ notice }: { notice: NoticeItem }) {
  const dismiss = useFeedbackStore((s) => s.dismissNotice);
  const [remaining, setRemaining] = useState(notice.duration);
  const [expiry] = useState(() => Date.now() + notice.duration);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = expiry - Date.now();
      if (left <= 0) {
        clearInterval(timer);
        dismiss(notice.id);
      } else {
        setRemaining(left);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [expiry, notice.id, dismiss]);

  const pct = Math.max(0, (remaining / notice.duration) * 100);
  const color =
    notice.level === "error"
      ? "#ef4444"
      : notice.level === "warn"
        ? "#f59e0b"
        : notice.level === "success"
          ? "#10b981"
          : "var(--accent, #10b981)";
  const Icon =
    notice.level === "error"
      ? AlertTriangle
      : notice.level === "warn"
        ? AlertTriangle
        : notice.level === "success"
          ? CheckCircle2
          : Info;

  return (
    <div
      role="status"
      className={`pointer-events-auto w-auto max-w-[min(36rem,calc(100vw-2rem))] max-h-[70vh] bg-[#242424] border rounded-xl p-4 pr-11 relative overflow-hidden animate-in fade-in zoom-in-95 duration-200 ${
        notice.level === "error"
          ? "border-red-500/40 shadow-[0_0_24px_rgba(239,68,68,0.18)]"
          : "border-white/15 shadow-xl"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Icon
          size={18}
          className="shrink-0 mt-0.5"
          style={{ color }}
        />
        <div className="flex-1 min-w-0 max-h-[calc(70vh-2.5rem)] overflow-y-auto whitespace-pre-line break-words text-center text-base sm:text-lg leading-relaxed text-gray-100">
          {notice.message}
        </div>
      </div>
      <button
        onClick={() => dismiss(notice.id)}
        className="absolute top-2 right-2 shrink-0 p-1 text-gray-400 hover:text-white hover:bg-white/10 rounded-md"
        aria-label="Dismiss notification"
        title="Close"
      >
        <X size={16} />
      </button>
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/5 overflow-hidden">
        <div
          className="h-full transition-[width] duration-100 ease-linear"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export default function FeedbackOverlay() {
  const notices = useFeedbackStore((s) => s.notices);
  const confirmRequest = useFeedbackStore((s) => s.confirmRequest);
  const resolveConfirm = useFeedbackStore((s) => s.resolveConfirm);
  const logsOpen = useFeedbackStore((s) => s.logsOpen);
  const closeLogs = useFeedbackStore((s) => s.closeLogs);
  const logs = useFeedbackStore((s) => s.logs);
  const clearLogs = useFeedbackStore((s) => s.clearLogs);

  return (
    <>
      {/* Centered, content-sized toasts */}
      <div className="fixed inset-0 z-[120] flex items-center justify-center pointer-events-none p-4">
        <div className="flex flex-col gap-2 items-center">
          {notices.map((notice) => (
            <NoticeToast key={notice.id} notice={notice} />
          ))}
        </div>
      </div>

      {/* Confirm dialog */}
      {confirmRequest && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-[#1f1f1f] border border-white/10 rounded-2xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3 mb-5">
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  confirmRequest.danger
                    ? "bg-red-500/15 text-red-400"
                    : "bg-emerald-500/15 text-emerald-400"
                }`}
              >
                <ShieldAlert size={20} />
              </div>
              <p className="text-sm text-gray-200 whitespace-pre-line leading-relaxed">
                {confirmRequest.message}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => resolveConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#2a2a2a] hover:bg-[#333] text-gray-300 text-sm font-medium transition-colors"
              >
                {confirmRequest.cancelLabel}
              </button>
              <button
                onClick={() => resolveConfirm(true)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                  confirmRequest.danger
                    ? "bg-red-500 hover:bg-red-400 text-white"
                    : "bg-emerald-500 hover:bg-emerald-400 text-gray-900"
                }`}
              >
                {confirmRequest.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-screen logs */}
      {logsOpen && (
        <div className="fixed inset-0 z-[140] bg-[#171717] flex flex-col">
          <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 bg-[#1A1A1A] shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                <Terminal size={18} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Logs</h2>
                <p className="text-[11px] text-gray-500">
                  {logs.length} {logs.length === 1 ? "entry" : "entries"} • errors, warnings and details
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={clearLogs}
                className="px-3 py-2 text-xs font-semibold bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors"
              >
                Clear
              </button>
              <button
                onClick={closeLogs}
                className="p-2 text-gray-400 hover:text-white hover:bg-[#2F2F2F] rounded-full transition-colors"
                aria-label="Close logs"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2 font-mono text-xs">
            {logs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-gray-600">
                <Terminal size={32} className="mb-3" />
                <p className="text-sm font-semibold uppercase tracking-wider">No logs yet</p>
                <p className="text-[11px] mt-1">Errors and messages will appear here.</p>
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`rounded-lg border p-3 ${
                    log.level === "error"
                      ? "bg-red-500/5 border-red-500/20"
                      : log.level === "warn"
                        ? "bg-amber-500/5 border-amber-500/20"
                        : "bg-[#1f1f1f] border-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                        log.level === "error"
                          ? "bg-red-500/15 text-red-400"
                          : log.level === "warn"
                            ? "bg-amber-500/15 text-amber-400"
                            : log.level === "success"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-blue-500/15 text-blue-400"
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className="text-[10px] text-gray-500">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-gray-200 whitespace-pre-wrap break-words leading-relaxed">
                    {log.message}
                  </div>
                  {log.detail && (
                    <pre className="mt-2 p-2 bg-black/40 rounded text-[10px] text-gray-400 overflow-x-auto whitespace-pre-wrap break-words">
                      {log.detail}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
