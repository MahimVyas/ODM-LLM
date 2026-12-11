"use client";

import { useState, useRef, useEffect, useCallback, memo } from "react";
import {
  Camera,
  Image as ImageIcon,
  Send,
  StopCircle,
  Loader2,
  DownloadCloud,
  ChevronDown,
  Cpu,
  Menu,
  Copy,
  Check,
  Pencil,
  Share,
  X,
  MessageCircle,
  Link2,
  FileText,
  MonitorSmartphone,
  ArrowLeft,
  Key,
  Brain,
  RefreshCw,
  Zap,
  Terminal,
  Trash2,
  Play,
  Database,
} from "lucide-react";
import {
  CreateWebWorkerMLCEngine,
  deleteModelAllInfoInCache,
  hasModelInCache,
} from "@mlc-ai/web-llm";
import ReactMarkdown from "react-markdown";
import { db, type ApiConfig, BUILTIN_GEMINI_ID, builtinGeminiConfig } from "@/lib/db";
import { AVAILABLE_MODELS, ENGINE_APP_CONFIG } from "@/lib/models";
import { useLiveQuery } from "dexie-react-hooks";
import Sidebar from "@/components/Sidebar";
import SettingsModal from "@/components/SettingsModal";
import StudyView from "@/components/StudyView";
import OnboardingGuide from "@/components/OnboardingGuide";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import FeedbackOverlay from "@/components/FeedbackOverlay";
import {
  useFeedbackStore,
  notify,
  addLog,
  confirmDialog,
} from "@/lib/feedback";
import { usePreferences, ACCENT_COLORS } from "@/lib/preferences";
import { VISION_TASKS } from "@/lib/vision";

const LAST_MODEL_KEY = "odm_last_model";

function summarizeVisionResults(results: Record<string, any>): string {
  const parts: string[] = [];
  if (typeof results.captioning === "string" && results.captioning)
    parts.push(`Caption: ${results.captioning}`);
  if (Array.isArray(results.classification) && results.classification.length)
    parts.push(
      `Objects: ${results.classification
        .map((c: any) => `${c.label} (${Math.round((c.score || 0) * 100)}%)`)
        .join(", ")}`,
    );
  if (typeof results.ocr === "string" && results.ocr.trim())
    parts.push(`OCR text: ${results.ocr.trim().slice(0, 1000)}`);
  if (Array.isArray(results.detection) && results.detection.length)
    parts.push(`Detected: ${results.detection.map((d: any) => d.label).join(", ")}`);
  if (Array.isArray(results.zeroshot) && results.zeroshot.length)
    parts.push(
      `Scene: ${results.zeroshot
        .map((z: any) => `${z.label} (${Math.round((z.score || 0) * 100)}%)`)
        .join(", ")}`,
    );
  if (Array.isArray(results.segmentation) && results.segmentation.length)
    parts.push(`Segments: ${results.segmentation.map((s: any) => s.label).join(", ")}`);
  if (results.embeddings)
    parts.push(`Embedding: ${results.embeddings.dimensions}-dim feature vector`);
  if (results.depth)
    parts.push(`Depth map: ${results.depth.width}×${results.depth.height}`);
  return parts.join("\n");
}

const MessageItem = memo(
  ({
    role,
    content,
    onEdit,
  }: {
    role: string;
    content: string;
    onEdit: (text: string) => void;
  }) => {
    const [isCopied, setIsCopied] = useState(false);

    const handleCopy = () => {
      navigator.clipboard.writeText(content);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    };

    return (
      <div
        className={`group flex w-full ${role === "user" ? "justify-end" : "justify-start"} mb-6`}
      >
        <div
          className={`flex flex-col gap-1.5 w-full ${role === "user" ? "items-end" : "items-start"}`}
        >
          <div
            className={`px-5 py-3.5 overflow-x-auto ${
              role === "user"
                ? "max-w-[90%] md:max-w-[80%] bg-[#2F2F2F] text-gray-100 rounded-3xl whitespace-pre-wrap"
                : "w-full max-w-full bg-transparent text-gray-100"
            }`}
          >
            {role === "user" ? (
              content
            ) : (
              <ReactMarkdown
                components={{
                  code({ node, inline, className, children, ...props }: any) {
                    return !inline ? (
                      <pre className="bg-[#0D0D0D] p-4 rounded-xl overflow-x-auto my-3 border border-white/5 font-mono text-sm leading-relaxed shadow-inner">
                        <code className="text-gray-300" {...props}>
                          {children}
                        </code>
                      </pre>
                    ) : (
                      <code
                        className="bg-[#2F2F2F] px-1.5 py-0.5 rounded text-gray-200 font-mono text-sm"
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  },
                  p: ({ children }) => (
                    <div className="mb-3 last:mb-0 leading-relaxed">
                      {children}
                    </div>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc ml-6 mb-3 space-y-1">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal ml-6 mb-3 space-y-1">
                      {children}
                    </ol>
                  ),
                  li: ({ children }) => (
                    <li className="leading-relaxed">{children}</li>
                  ),
                  strong: ({ children }) => (
                    <strong className="font-semibold text-white">
                      {children}
                    </strong>
                  ),
                  a: ({ children, href }) => (
                    <a
                      href={href}
                      className="text-blue-400 hover:underline transition-colors"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {content}
              </ReactMarkdown>
            )}
          </div>

          <div
            className={`flex items-center gap-1 ${role === "user" ? "pr-4" : "pl-1"} opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-200`}
          >
            <button
              onClick={handleCopy}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-[#3F3F3F] rounded-md transition-colors"
              title="Copy Text"
            >
              {isCopied ? (
                <Check size={14} className="text-emerald-400" />
              ) : (
                <Copy size={14} />
              )}
            </button>
            {role === "user" && (
              <button
                onClick={() => onEdit(content)}
                className="p-1.5 text-gray-400 hover:text-white hover:bg-[#3F3F3F] rounded-md transition-colors"
                title="Edit Prompt"
              >
                <Pencil size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  },
);
MessageItem.displayName = "MessageItem";

// 🧠 MODEL INSIGHT PANEL COMPONENT
function ModelInsightPanel({
  showInsight,
  setShowInsight,
  useCloudApi,
  activeApiConfig,
  activeModel,
  activeModelId,
  isGenerating,
  isThinking,
  streamingContent,
  messages,
  pendingInput,
  contextWindowSize,
}: {
  showInsight: boolean;
  setShowInsight: (v: boolean) => void;
  useCloudApi: boolean;
  activeApiConfig: any;
  activeModel: any;
  activeModelId: string;
  isGenerating: boolean;
  isThinking: boolean;
  streamingContent: string;
  messages: any[];
  pendingInput: string;
  contextWindowSize: number;
}) {
  const tokensUsed = Math.ceil(
    messages.reduce((acc, m) => acc + m.content.length, 0) / 4 +
      (streamingContent ? streamingContent.length / 4 : 0) +
      (pendingInput ? pendingInput.length / 4 : 0),
  );
  const tokensRemaining = Math.max(0, contextWindowSize - tokensUsed);

  if (!showInsight) return null;

  return (
    <aside
      className="fixed right-4 top-[76px] bottom-28 z-30 w-[min(24rem,calc(100vw-2rem))] bg-[#171717] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300"
      aria-label="Model insight"
    >
        <div className="flex items-center justify-between p-6 border-b border-white/5 bg-[#171717] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
              <Brain size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">
                Model Insight
              </h2>
              <p className="text-xs text-gray-400 uppercase tracking-wider">
                Technical Details
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowInsight(false)}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#212121] rounded-full transition-all duration-200"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-[#171717]">
          <section className="space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <Cpu size={14} className="text-emerald-400" />
              Model Identity
            </h3>
            <div className="space-y-2">
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Name</span>
                <span className="text-sm font-medium text-gray-200">
                  {useCloudApi
                    ? activeApiConfig?.name || "Cloud API"
                    : activeModel?.name || "Unknown"}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Provider</span>
                <span className="text-sm font-medium text-gray-200">
                  {useCloudApi
                    ? activeApiConfig?.provider || "cloud"
                    : "Local WebLLM (WebGPU)"}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Model ID</span>
                <span className="text-xs font-mono text-gray-300 truncate">
                  {useCloudApi
                    ? activeApiConfig?.model || "—"
                    : activeModelId || "—"}
                </span>
              </div>
            </div>
          </section>

          {/* 📊 Per-model technical details (local models) */}
          {!useCloudApi && activeModel && (
            <section className="space-y-3">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Database size={14} className="text-blue-400" />
                Model Details
              </h3>
              <div className="space-y-2">
                {[
                  ["Architecture", activeModel.architecture],
                  ["Quantization", activeModel.quantization],
                  ["Native context", `${activeModel.contextWindow.toLocaleString()} tokens`],
                  ["Parameters", activeModel.params],
                  ["Download size", activeModel.size],
                  ["License", activeModel.license],
                  ["Speed", activeModel.speed],
                  ["Memory", activeModel.memory],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-3 p-3 bg-[#1f1f1f] border border-white/5 rounded-xl"
                  >
                    <span className="text-xs text-gray-500 shrink-0">{label}</span>
                    <span className="text-xs font-medium text-gray-200 text-right">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
              <div className="p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">
                  Best for
                </div>
                <p className="text-xs text-gray-300 leading-relaxed">
                  {activeModel.bestFor}
                </p>
              </div>
              <div className="p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">
                  Capabilities
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeModel.capabilities.map((cap: string) => (
                    <span
                      key={cap}
                      className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ☁️ Cloud provider details */}
          {useCloudApi && activeApiConfig && (
            <section className="space-y-3">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Database size={14} className="text-blue-400" />
                Provider Details
              </h3>
              <div className="space-y-2">
                {[
                  ["Provider", activeApiConfig.provider],
                  ["Model", activeApiConfig.model],
                  ["Endpoint", activeApiConfig.baseUrl || "Default"],
                  ["Key", "•••• stored locally"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-3 p-3 bg-[#1f1f1f] border border-white/5 rounded-xl"
                  >
                    <span className="text-xs text-gray-500 shrink-0">{label}</span>
                    <span className="text-xs font-medium text-gray-200 text-right truncate">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <FileText size={14} className="text-blue-400" />
              Context Window
            </h3>
            <div className="flex items-end justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-2xl font-bold text-white">
                    {tokensUsed.toLocaleString()}
                  </span>
                  <span className="text-xs text-gray-500">estimated tokens used</span>
                </div>
                <div className="w-full bg-[#1A1A1A] rounded-full h-2 border border-white/5 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{
                      width: Math.min(
                        100,
                        (tokensUsed / contextWindowSize) * 100,
                      ),
                    }}
                  />
                </div>
              </div>
              <div className="text-right">
                <span className="text-sm font-bold text-gray-200">
                  {contextWindowSize.toLocaleString()}
                </span>
                <span className="text-xs text-gray-500">max tokens</span>
              </div>
            </div>
            <div className="flex justify-between text-xs text-gray-500 pt-1">
              <span>Approximation: text length ÷ 4</span>
              <span>{tokensRemaining.toLocaleString()} remaining</span>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <Zap size={14} className="text-purple-400" />
              Intelligence & Features
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">
                  Smart Level
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold text-purple-400">
                    {activeModel?.params || "N/A"}
                  </span>
                  <span className="text-xs text-gray-500">params</span>
                </div>
              </div>
              <div className="p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">
                  Status
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-sm font-bold text-emerald-400">
                    {isGenerating ? "Generating" : isThinking ? "Thinking" : "Idle"}
                  </span>
                  <span className="text-xs text-gray-500">
                    {isGenerating ? "streaming" : ""}
                  </span>
                </div>
              </div>
            </div>
            <div className="p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
              <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">
                Main Features
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                {activeModel?.description ||
                  "Cloud AI provider — features depend on selected model and provider."}
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <Terminal size={14} className="text-blue-400" />
              Generation Details
            </h3>
            <div className="space-y-2">
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Mode</span>
                <span className="text-sm font-medium text-gray-200">
                  {useCloudApi ? "Cloud API (Streaming)" : "Local WebLLM (WebGPU)"}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Streaming</span>
                <span className="text-sm font-medium text-gray-200">
                  {isGenerating ? "Active" : "Standby"}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Thinking</span>
                <span className={`text-sm font-medium ${isThinking ? "text-emerald-400" : "text-gray-400"}`}>
                  {isThinking ? "Preparing request" : "No active request"}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <span className="text-xs text-gray-500">Vision</span>
                <span className="text-sm font-medium text-gray-200">
                  {activeModel?.id?.includes("vision") ||
                  activeModel?.id?.includes("VLM")
                    ? "Enabled"
                    : "Disabled"}
                </span>
              </div>
            </div>
            <div className="p-3 bg-[#1A1A1A] border border-white/5 rounded-xl text-xs text-gray-400">
              <p className="mb-2">How it works:</p>
              <p className="leading-relaxed">
                {useCloudApi
                  ? "Your prompt is sent securely to the selected cloud AI provider via a streaming API connection. Tokens are generated and streamed back in real-time."
                  : "The model runs entirely in your browser via WebGPU and WebAssembly. The newest turns are sent in a sliding context window, so an older chat does not stop the current response. Tokens are generated locally on your device — no data leaves your computer."}
              </p>
            </div>
          </section>

          <div className="pt-4 border-t border-white/5 flex gap-3">
            <button
              onClick={() => setShowInsight(false)}
              className="flex-1 py-3 bg-[#1A1A1A] hover:bg-[#212121] border border-white/10 text-gray-300 rounded-xl font-medium transition-colors"
            >
              Close
            </button>
            <button
              onClick={() => setShowInsight(false)}
              className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold transition-colors shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center justify-center gap-2"
            >
              <RefreshCw size={16} /> Refresh Stats
            </button>
          </div>
        </div>
    </aside>
  );
}

export default function Home() {
  const { status } = useSession();
  const router = useRouter();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // States
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [shareTextCopied, setShareTextCopied] = useState(false);

  // 🚀 NEW: Auto-init and Model Selection States
  const [showModelSelector, setShowModelSelector] = useState(false);
  const [installedModels, setInstalledModels] = useState<string[]>([]);
  const [isDeletingModel, setIsDeletingModel] = useState(false);

  // ☁️ NEW: Cloud API Mode States
  const [useCloudApi, setUseCloudApi] = useState(false);
  const [apiConfigs, setApiConfigs] = useState<ApiConfig[]>([]);
  const [activeApiConfig, setActiveApiConfig] = useState<ApiConfig | null>(null);
  const [showApiSelector, setShowApiSelector] = useState(false);
  const [localInitFailed, setLocalInitFailed] = useState(false);
  const [localInitError, setLocalInitError] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/");
    }
  }, [status, router]);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // ☁️ Load API configurations from IndexedDB
  useEffect(() => {
    const loadApiConfigs = async () => {
      try {
        let configs = await db.apiConfigs.orderBy("createdAt").reverse().toArray();

        // ☁️ Register the built-in Gemini provider when the server has a key.
        // It stores no secret in the browser — the server injects the key.
        let geminiAvailable = false;
        try {
          const status = await fetch("/api/study").then((r) => r.json());
          geminiAvailable = !!status?.configured;
        } catch {
          geminiAvailable = false;
        }

        if (geminiAvailable && !configs.some((c) => c.id === BUILTIN_GEMINI_ID)) {
          const builtin = builtinGeminiConfig("gemini-3.8-flash");
          await db.apiConfigs.add(builtin);
          configs = [builtin, ...configs];
        }

        setApiConfigs(configs);

        // ☁️ Gemini is the default cloud option: activate it when nothing
        // else is active yet.
        const active =
          configs.find((c) => c.isActive) ||
          (geminiAvailable ? configs.find((c) => c.id === BUILTIN_GEMINI_ID) : undefined);
        if (active) {
          if (!active.isActive) {
            await db.apiConfigs.update(active.id, { isActive: true });
            setActiveApiConfig({ ...active, isActive: true });
          } else {
            setActiveApiConfig(active);
          }
        }
      } catch (e: any) {
        addLog("error", "Failed to load API configs", e?.stack || String(e));
      }
    };
    loadApiConfigs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [activeModelId, setActiveModelId] = useState<string>(
    AVAILABLE_MODELS[0].id,
  );
  const [lastModelId, setLastModelId] = useState<string | null>(null);
  const activeModel = AVAILABLE_MODELS.find((m) => m.id === activeModelId);

  useEffect(() => {
    try {
      setLastModelId(localStorage.getItem(LAST_MODEL_KEY));
    } catch {
      /* ignore */
    }
  }, []);

  // ▶️ Target for the Continue action: last used model if still available,
  // otherwise any available (downloaded, else first) model.
  const continuePool =
    installedModels.length > 0
      ? installedModels
      : AVAILABLE_MODELS.map((m) => m.id);
  const continueTargetId =
    lastModelId && continuePool.includes(lastModelId)
      ? lastModelId
      : continuePool[0];
  const continueTarget = AVAILABLE_MODELS.find((m) => m.id === continueTargetId);

  const dbMessages = useLiveQuery(
    async () => {
      if (!currentChatId) return [];
      return await db.messages.where("chatId").equals(currentChatId).toArray();
    },
    [currentChatId],
    [] as any[],
  );

  const [input, setInput] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const engineRef = useRef<any>(null);
  const engineWorkerRef = useRef<Worker | null>(null);
  const visionWorkerRef = useRef<Worker | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Holds the latest startEngine so the cache-scan callback (declared earlier)
  // never references the later `const` directly (avoids a TDZ error).
  const startEngineRef = useRef<((modelId: string) => Promise<void>) | null>(null);

  const [isEngineLoading, setIsEngineLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingText, setLoadingText] = useState("Preparing download...");

  const [isGenerating, setIsGenerating] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [visionStatus, setVisionStatus] = useState("");
  const [visionResults, setVisionResults] = useState<Record<string, any> | null>(null);
  const [streamingContent, setStreamingContent] = useState("");
  const [showInsight, setShowInsight] = useState(false);
  const [showStudy, setShowStudy] = useState(false);

  // 📣 Global feedback (toasts, confirm dialogs, logs) lives in a shared store
  const showNotice = useCallback((message: string, isError?: boolean) => {
    const looksLikeError =
      /(error|failed|❌|exceeded|not supported|quota|denied|invalid|unable|cannot)/i.test(
        message,
      );
    const level =
      isError === true
        ? "error"
        : isError === false
          ? "info"
          : looksLikeError
            ? "error"
            : "info";
    notify(message, level);
  }, []);
  const logCount = useFeedbackStore((s) => s.logs.length);
  const openLogs = useFeedbackStore((s) => s.openLogs);

  const messages = dbMessages || [];

  const ensureVisionWorker = () => {
    if (!visionWorkerRef.current) {
      visionWorkerRef.current = new Worker(
        new URL("../vision-worker", import.meta.url),
        { type: "module" },
      );
    }
    return visionWorkerRef.current;
  };

  useEffect(() => {
    return () => {
      visionWorkerRef.current?.terminate();
      engineWorkerRef.current?.terminate();
    };
  }, []);

  // 📋 Capture uncaught errors and unhandled promise rejections into the logs
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      addLog("error", event.message || "Uncaught error", event.error?.stack);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: any = event.reason;
      addLog(
        "error",
        reason?.message ? String(reason.message) : String(reason),
        reason?.stack,
      );
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [addLog]);

  // 🎨 Apply appearance preferences to the document
  const accent = usePreferences((s) => s.accent);
  const reduceMotion = usePreferences((s) => s.reduceMotion);
  const compact = usePreferences((s) => s.compact);
  const visionTasks = usePreferences((s) => s.visionTasks);
  const setVisionTasks = usePreferences((s) => s.setVisionTasks);
  const unloadVisionAfterUse = usePreferences((s) => s.unloadVisionAfterUse);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", ACCENT_COLORS[accent]);
    root.classList.toggle("reduce-motion", reduceMotion);
    root.classList.toggle("compact-mode", compact);
  }, [accent, reduceMotion, compact]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, streamingContent, visionStatus]);

  // 🚀 LOGIC: Scan Cache for installed models
  // - If exactly 1 exists: Auto-initialize
  // - If 0 or multiple exist: Automatically show the selection popup
  const scanCacheAndInit = useCallback(async () => {
    try {
      const results = await Promise.all(
        AVAILABLE_MODELS.map(async (m) => ({
          id: m.id,
          cached: await hasModelInCache(m.id, ENGINE_APP_CONFIG).catch(() => false),
        })),
      );
      const installedArr = results.filter((r) => r.cached).map((r) => r.id);

      setInstalledModels(installedArr);

      // Check conditions for auto-start vs showing the popup
      if (!engineRef.current && !isEngineLoading) {
        if (installedArr.length === 1) {
          // Exactly one model found: Boot it instantly!
          setActiveModelId(installedArr[0]);
          startEngineRef.current?.(installedArr[0]);
        } else {
          // 0 models or Multiple models found: Pop the menu open automatically!
          setShowModelSelector(true);
        }
      }
    } catch (e: any) {
      addLog("warn", "Cache scan failed", e?.stack || String(e));
    }
  }, []);

  useEffect(() => {
    scanCacheAndInit();
  }, [scanCacheAndInit]);

  // 🗑️ Re-scan cached models whenever they are cleared/deleted elsewhere (e.g. Settings)
  useEffect(() => {
    const handleModelsCleared = () => {
      scanCacheAndInit();
    };
    window.addEventListener("odm:modelsCleared", handleModelsCleared);
    return () =>
      window.removeEventListener("odm:modelsCleared", handleModelsCleared);
  }, [scanCacheAndInit]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex h-screen bg-[#212121] items-center justify-center">
        <Loader2 className="animate-spin text-gray-400" size={32} />
      </div>
    );
  }

  const runAppleDiagnostics = async () => {
    try {
      const nav = navigator as any;
      if (!nav.gpu) {
        showNotice(
          "❌ WebGPU is completely disabled or not supported on this browser.",
        );
        return;
      }
      const adapter = await nav.gpu.requestAdapter();
      if (!adapter) {
        showNotice(
          "❌ WebGPU is turned on, but Apple refused to provide a GPU adapter for this site.",
        );
        return;
      }
      const hasF16 = adapter.features.has("shader-f16");
      showNotice(
        `✅ WebGPU is working!\nGPU: ${adapter.name || "Apple GPU"}\nF16 Support: ${hasF16 ? "Yes" : "No (Models may crash)"}`,
      );
    } catch (e: any) {
      showNotice(`Diagnostic Error: ${e.message}`);
    }
  };

  const getFormattedChat = () => {
    return messages
      .map((m: any) => `${m.role === "user" ? "You" : "ODM"}:\n${m.content}`)
      .join("\n\n---\n\n");
  };

  // 🔢 Estimate token count (approximation: ~4 chars per token)
  const estimateTokens = (text: string) => {
    return Math.ceil(text.length / 4);
  };

  // 📊 Get context window size for active model
  const getContextWindowSize = () => {
    if (useCloudApi && activeApiConfig) {
      // Cloud providers typically have larger contexts
      const provider = activeApiConfig.provider;
      if (provider === "anthropic") return 200000;
      if (provider === "google") return 1000000;
      if (provider === "groq") return 32768;
      return 128000; // OpenAI default
    }
    // WebLLM's bundled app configuration sets these local models to 4K.
    // Match runtime behavior instead of the models' advertised native limits.
    return 4096;
  };

  const buildSlidingContext = (
    history: Array<{ role: string; content: string }>,
    newestMessage: { role: string; content: string },
    contextWindow: number,
  ) => {
    // Reserve room for the answer and chat-template tokens. This trims only the
    // request payload; the complete conversation remains saved in IndexedDB.
    const inputBudget = Math.max(512, contextWindow - 1024);
    const selected = [newestMessage];
    let estimatedTokens = estimateTokens(newestMessage.content);

    for (let index = history.length - 1; index >= 0; index -= 1) {
      const message = history[index];
      const messageTokens = estimateTokens(message.content);
      if (estimatedTokens + messageTokens > inputBudget) break;
      selected.unshift(message);
      estimatedTokens += messageTokens;
    }

    return selected;
  };

  const handleWhatsAppShare = () => {
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent("Check out this conversation with ODM AI:\n\n" + getFormattedChat())}`,
      "_blank",
    );
    setShowShareModal(false);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(`ODM Chat Export\n\n${getFormattedChat()}`);
    setShareTextCopied(true);
    setTimeout(() => {
      setShareTextCopied(false);
      setShowShareModal(false);
    }, 1500);
  };

  const handleCopyLink = () => {
    try {
      const encodedChat = btoa(encodeURIComponent(JSON.stringify(messages)));
      const shareUrl = `${window.location.origin}/share?data=${encodedChat}`;
      if (shareUrl.length > 2000) {
        showNotice(
          "This chat is too long to generate a local link. Please use 'Copy Text' instead.",
        );
        return;
      }
      navigator.clipboard.writeText(shareUrl);
      setShareLinkCopied(true);
      setTimeout(() => {
        setShareLinkCopied(false);
        setShowShareModal(false);
      }, 1500);
    } catch (e) {
      showNotice("Failed to generate link.");
    }
  };

  const handleEditPrompt = (text: string) => {
    setInput(text);
    textareaRef.current?.focus();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      ensureVisionWorker();
      setSelectedImage(URL.createObjectURL(file));
      const reader = new FileReader();
      reader.onloadend = () => {
        if (fileInputRef.current)
          fileInputRef.current.dataset.base64 = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  // 🚀 REFACTORED: Engine start logic moved to isolated function
  const startEngine = async (modelId: string) => {
    // ☁️ Skip local engine init if cloud API mode is active
    if (useCloudApi) {
      setShowModelSelector(false);
      return;
    }

    // 💾 Remember the last used model for the Continue action
    try {
      localStorage.setItem(LAST_MODEL_KEY, modelId);
      setLastModelId(modelId);
    } catch {
      /* ignore */
    }

    // 🔍 Check WebGPU availability and storage quota before attempting to init
    try {
      const nav = navigator as any;
      if (!nav.gpu) {
        showNotice(
          "❌ WebGPU is not supported in this browser. Please use Chrome, Edge, or Safari with WebGPU enabled.",
        );
        setIsEngineLoading(false);
        return;
      }
      const adapter = await nav.gpu.requestAdapter();
      if (!adapter) {
        showNotice(
          "❌ WebGPU is enabled but no GPU adapter was found. Please check your browser flags and drivers.",
        );
        setIsEngineLoading(false);
        return;
      }

      // 🗄️ Check storage quota before downloading model
      if ("storage" in navigator && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        const quotaGB = (estimate.quota || 0) / (1024 * 1024 * 1024);
        const usageGB = (estimate.usage || 0) / (1024 * 1024 * 1024);
        // The browser can report usage slightly above quota; never show negative.
        const freeGB = Math.max(0, quotaGB - usageGB);
        const overQuota = usageGB >= quotaGB;

        // Warn if less than 1GB free (smallest model is ~800MB).
        // Only run the check when a storage estimate with a real quota is available.
        if (quotaGB > 0 && freeGB < 1) {
          showNotice(
            `⚠️ Low Storage Space\n\n${
              overQuota
                ? `Storage is full (${usageGB.toFixed(1)} GB used of ${quotaGB.toFixed(1)} GB quota).`
                : `Only ${freeGB.toFixed(1)} GB free of ${quotaGB.toFixed(1)} GB quota.`
            }\n\nThe quota is set by your browser and shared by model weights, vision models, chat history and other site data. Model downloads need significant space.\n\nFree up space in Settings → Models & Storage (delete unused models and vision models), or free disk space and reload.\n\nTip: enabling persistent storage in Settings helps the browser keep your models.`,
          );
          setIsEngineLoading(false);
          return;
        }
      }
    } catch (e: any) {
      showNotice(`❌ WebGPU check failed: ${e.message}`);
      setIsEngineLoading(false);
      return;
    }

    setShowModelSelector(false);
    setIsEngineLoading(true);
    setLoadingProgress(0);

    try {
      engineWorkerRef.current?.terminate();
      // 🛠 Fixed: Remove .ts extension for Next.js webpack worker resolution
      const worker = new Worker(new URL("../worker", import.meta.url), {
        type: "module",
      });
      engineWorkerRef.current = worker;

      engineRef.current = await CreateWebWorkerMLCEngine(worker, modelId, {
        appConfig: ENGINE_APP_CONFIG,
        initProgressCallback: (info: any) => {
          setLoadingProgress(Math.round(info.progress * 100));
          setLoadingText(info.text);
        },
      });
    } catch (error: any) {
      addLog("error", "Failed to load engine", error?.stack || String(error));
      const msg = error.message || String(error);

      engineWorkerRef.current?.terminate();
      engineWorkerRef.current = null;

      // 🛑 Handle storage quota exceeded specifically
      if (
        error.name === "QuotaExceededError" ||
        msg.includes("QuotaExceeded") ||
        msg.includes("quota") ||
        msg.includes("storage")
      ) {
        setLocalInitFailed(true);
        setLocalInitError(
          `Storage Quota Exceeded\n\nYour browser has run out of storage space for AI model weights.\n\nPlease:\n1. Go to Settings → "Clear Cache" to free up space\n2. Try a smaller model\n3. Or switch to Cloud API mode instead\n\nError: ${msg}`,
        );
      }
      // 🌐 Handle HuggingFace download / network errors — offer Cloud API fallback
      else if (
        msg.includes("failed to fetch") ||
        msg.includes("huggingface.co") ||
        msg.includes("ArtifactIndexedDBCache") ||
        msg.includes("TypeError") ||
        msg.includes("network")
      ) {
        setLocalInitFailed(true);
        setLocalInitError(
          `Model Download Failed\n\nUnable to download model weights from HuggingFace due to CORS or network restrictions.\n\nUse Cloud API mode instead — no model download required.\n\nError: ${msg}`,
        );
      }
      // ⚙️ WebGPU / other errors
      else {
        setLocalInitFailed(true);
        setLocalInitError(
          `Initialization Failed: ${msg || "Your device may not support WebGPU. Please check the browser console for details."}`,
        );
      }
    } finally {
      setIsEngineLoading(false);
    }
  };

  // Keep the ref in sync so earlier-declared callbacks can invoke startEngine safely
  startEngineRef.current = startEngine;

  // ▶️ Quick resume: pick the last used model (or an available one)
  const handleContinue = async () => {
    if (!continueTargetId) {
      setShowModelSelector(true);
      return;
    }
    setActiveModelId(continueTargetId);
    setShowModelSelector(false);
    await startEngine(continueTargetId);
  };

  // 🗑️ Delete a single locally cached model
  const handleDeleteModel = async (modelId: string) => {
    const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (!model) return;

    const confirmed = await confirmDialog(
      `Delete "${model.name}" from local browser storage?\n\nYou will need to re-download this model to use it again.`,
      { confirmLabel: "Delete", danger: true },
    );
    if (!confirmed) return;

    setIsDeletingModel(true);
    try {
      // 🗄️ Delete through the WebLLM cache layer so the artifact store
      // (IndexedDB / Cache API) is actually cleaned for this specific model.
      await deleteModelAllInfoInCache(modelId, ENGINE_APP_CONFIG);

      setInstalledModels((prev) => prev.filter((id) => id !== modelId));

      // Clean up any running engine that was using the deleted model
      if (engineRef.current) {
        try {
          engineRef.current.dispose?.();
        } catch (e: any) {
          addLog("warn", "Failed to dispose engine", e?.stack || String(e));
        }
        engineRef.current = null;
      }
      engineWorkerRef.current?.terminate();
      engineWorkerRef.current = null;

      if (activeModelId === modelId) {
        setActiveModelId(AVAILABLE_MODELS[0].id);
      }

      // Refresh the cached-models list (auto-starts the engine if one remains)
      await scanCacheAndInit();

      notify(`"${model.name}" deleted from local cache.`, "success");
    } catch (e: any) {
      addLog("error", "Failed to delete model", e?.stack || String(e));
      notify(`Failed to delete model: ${e?.message || e}`, "error");
    } finally {
      setIsDeletingModel(false);
    }
  };

  // ☁️ NEW: Send message via cloud API provider
  const handleSendCloud = async () => {
    if (!input.trim() && !selectedImage) return;
    if (!activeApiConfig) {
      showNotice("No active API configuration. Please add one in Settings.");
      return;
    }

    // Create abort controller for this request
    abortControllerRef.current = new AbortController();
    stoppedRef.current = false;

    setIsGenerating(true);
    let chatId = currentChatId;

    if (!chatId) {
      chatId = crypto.randomUUID();
      await db.chats.add({
        id: chatId,
        title: input.slice(0, 30) || "New Chat",
        updatedAt: Date.now(),
      });
      setCurrentChatId(chatId);
    }

    const finalPrompt = input || "What do you see in this image?";
    await db.messages.add({
      chatId,
      role: "user" as const,
      content: finalPrompt,
      hasImage: !!selectedImage,
    });
    setInput("");
    setSelectedImage(null);

    // 🧠 Set thinking state before generation starts
    setIsThinking(true);
    setStreamingContent("");

    try {
      const apiMessages = messages.map((msg: any) => ({
        role: msg.role,
        content: msg.content,
      }));
      apiMessages.push({ role: "user", content: finalPrompt });

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeApiConfig.provider as any,
          apiKey: activeApiConfig.apiKey,
          model: activeApiConfig.model,
          baseUrl: activeApiConfig.baseUrl,
          messages: apiMessages,
          temperature: 0.7,
          stream: true,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok || !response.body) {
        const errorText = await response.text().catch(() => "");
        throw new Error(errorText || `Provider error: ${response.status}`);
      }

      let fullReply = "";
      setStreamingContent("");
      setIsThinking(false);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (stoppedRef.current) break;
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // keep incomplete line in buffer

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            // OpenAI-compatible delta
            const delta = parsed.choices?.[0]?.delta?.content || "";
            // Anthropic delta
            const anthropicDelta = parsed.delta?.text || "";
            // Google text
            const googleText = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
            const content = delta || anthropicDelta || googleText;
            if (content) {
              fullReply += content;
              setStreamingContent(fullReply);
            }
          } catch {
            // ignore parse errors on partial lines
          }
        }
      }

      // If stopped, save partial content and don't mark as complete
      if (stoppedRef.current) {
        if (fullReply.trim()) {
          await db.messages.add({
            chatId,
            role: "assistant",
            content: fullReply,
            hasImage: false,
          });
          await db.chats.update(chatId, { updatedAt: Date.now() });
        }
        return;
      }

      await db.messages.add({
        chatId,
        role: "assistant",
        content: fullReply,
        hasImage: false,
      });
      await db.chats.update(chatId, { updatedAt: Date.now() });
    } catch (error: any) {
      setIsThinking(false);
      // AbortError is expected when user stops - don't show error
      if (error.name === "AbortError" || stoppedRef.current) return;

      // 🪟 Handle context window exceeded
      if (
        error.name === "ContextWindowSizeExceededError" ||
        error.message?.includes("ContextWindowSizeExceeded") ||
        error.message?.includes("context window") ||
        error.message?.includes("prompt tokens exceed")
      ) {
        const contextSize = getContextWindowSize();
        showNotice(
          `⚠️ Context Window Exceeded\n\nYour conversation is too long for this model's context window.\n\nPrompt tokens: ~4679\nContext window: ${contextSize}\n\nSuggestions:\n1. Clear chat history and start a new conversation\n2. Delete older messages to free up context\n3. Use a model with a larger context window\n4. Switch to a different AI provider via Settings\n\nError: ${error.message}`,
        );
        return;
      }

      addLog("error", "Cloud generation error", error?.stack || String(error));
      showNotice(`Cloud generation failed: ${error.message || "Unknown provider error"}`);
      await db.messages.add({
        chatId,
        role: "assistant",
        content: "Error generating response.",
        hasImage: false,
      });
    } finally {
      setIsGenerating(false);
      setStreamingContent("");
      abortControllerRef.current = null;
    }
  };

  // 🎓 Generate text for the Study mode.
  // Priority: server-side Gemini (Study tab) → active cloud provider → local engine.
  const generateStudyText = async (prompt: string): Promise<string> => {
    // 1️⃣ Built-in Gemini on the server (key never leaves the server).
    // Google sheds load with transient 503s, so retry a couple of times
    // before falling back to the active cloud provider.
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let notConfigured = false;
    for (let attempt = 1; attempt <= 3 && !notConfigured; attempt++) {
      try {
        const res = await fetch("/api/study", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, temperature: 0.4 }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.text) return data.text as string;
        } else {
          const err = await res.json().catch(() => ({}));
          const msg = String(err?.error || `HTTP ${res.status}`);
          // 503 with "not configured" = no server key → fall through at once.
          if (res.status === 503 && /not configured/i.test(msg)) {
            notConfigured = true;
          } else if (res.status === 429) {
            // The server already retried with long backoff — a quota error
            // won't clear in seconds. Fall through to the cloud provider
            // (it may be a different one) instead of hammering Gemini.
            addLog("warn", "Study Gemini rate-limited", msg.slice(0, 200));
            break;
          } else if (attempt < 3) {
            addLog(
              "warn",
              `Study Gemini attempt ${attempt} failed, retrying`,
              `${res.status}: ${msg.slice(0, 200)}`,
            );
            await delay(1200 * attempt);
          } else {
            addLog("warn", "Study Gemini request failed", `${res.status}: ${msg.slice(0, 200)}`);
          }
        }
      } catch (e: any) {
        if (attempt < 3) {
          addLog("warn", `Study Gemini attempt ${attempt} unreachable, retrying`, e?.stack || String(e));
          await delay(1200 * attempt);
        } else {
          addLog("warn", "Study Gemini unreachable", e?.stack || String(e));
        }
      }
    }

    // 2️⃣ Active cloud provider.
    if (useCloudApi && activeApiConfig) {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeApiConfig.provider as any,
          apiKey: activeApiConfig.apiKey,
          model: activeApiConfig.model,
          baseUrl: activeApiConfig.baseUrl,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.4,
          stream: true,
        }),
      });
      if (!response.ok || !response.body) {
        const errorText = await response.text().catch(() => "");
        throw new Error(errorText || `Provider error: ${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            const delta =
              parsed.choices?.[0]?.delta?.content ||
              parsed.delta?.text ||
              parsed.candidates?.[0]?.content?.parts?.[0]?.text ||
              "";
            full += delta;
          } catch {
            /* ignore partial lines */
          }
        }
      }
      return full;
    }

    if (!engineRef.current) {
      if (notConfigured) {
        throw new Error(
          "Gemini is not configured on the server. Add GEMINI_API_KEY to your environment " +
            "(Vercel: Project Settings → Environment Variables, then redeploy; locally: .env.local) " +
            "— or load a local model / enable Cloud API mode.",
        );
      }
      throw new Error("Load a local model first, or configure Cloud API mode.");
    }
    const completion = await engineRef.current.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4,
      stream: false,
    });
    return completion?.choices?.[0]?.message?.content ?? "";
  };

  // 🖼️ Extract text from an image: Gemini vision on the server first,
  // then the local vision worker (OCR + caption) as a fallback.
  const extractImageText = async (file: File): Promise<string> => {
    const readDataUrl = () =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });

    // 1️⃣ Gemini vision (multimodal OCR + description) via the server route.
    try {
      const dataUrl = await readDataUrl();
      const comma = dataUrl.indexOf(",");
      const meta = dataUrl.slice(5, comma); // "image/png;base64"
      const res = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt:
            "Extract ALL visible text from this image exactly as written (OCR). " +
            "Then add one line starting with 'Description:' summarising what the image shows. " +
            "If there is no text, only give the description.",
          image: { data: dataUrl.slice(comma + 1), mimeType: meta.split(";")[0] || "image/png" },
          temperature: 0,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.text?.trim()) return data.text.trim();
      } else if (res.status !== 503) {
        const err = await res.json().catch(() => ({}));
        addLog("warn", "Gemini image extraction failed", err?.error || `HTTP ${res.status}`);
      }
    } catch (e: any) {
      addLog("warn", "Gemini image extraction failed", e?.stack || String(e));
    }

    // 2️⃣ Local vision worker fallback.
    try {
      const worker = ensureVisionWorker();
      const dataUrl = await readDataUrl();
      return await new Promise<string>((resolve) => {
        const handler = (e: MessageEvent) => {
          const d = e.data;
          if (d.status === "complete") {
            worker.removeEventListener("message", handler);
            const parts: string[] = [];
            if (typeof d.results?.ocr === "string" && d.results.ocr.trim())
              parts.push(d.results.ocr.trim());
            if (typeof d.results?.captioning === "string" && d.results.captioning)
              parts.push(`Caption: ${d.results.captioning}`);
            if (d.results?.classification?.[0]?.label)
              parts.push(`Detected: ${d.results.classification[0].label}`);
            resolve(parts.join("\n"));
          } else if (d.status === "error") {
            worker.removeEventListener("message", handler);
            resolve("");
          }
        };
        worker.addEventListener("message", handler);
        worker.postMessage({
          type: "analyze",
          imageData: dataUrl,
          tasks: ["ocr", "captioning"],
        });
      });
    } catch (e: any) {
      addLog("warn", "Image text extraction failed", e?.stack || String(e));
      return "";
    }
  };

  // 🛑 Stop current generation (local WebLLM or Cloud API)
  const handleStopGeneration = () => {
    stoppedRef.current = true;

    // Stop cloud API fetch
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Stop local WebLLM generation
    if (engineRef.current) {
      try {
        engineRef.current.interruptGenerate();
      } catch (e: any) {
        addLog("warn", "Failed to interrupt local generation", e?.stack || String(e));
      }
    }

    setIsGenerating(false);
    setIsThinking(false);
    setStreamingContent("");
    abortControllerRef.current = null;
  };

  const handleSend = async () => {
    // ☁️ Route to cloud API if enabled
    if (useCloudApi) {
      return handleSendCloud();
    }

    if (!input.trim() && !selectedImage) return;
    if (!engineRef.current) return;

    // Create abort tracking for this request
    stoppedRef.current = false;

    setIsGenerating(true);
    ensureVisionWorker();
    let chatId = currentChatId;

    if (!chatId) {
      chatId = crypto.randomUUID();
      await db.chats.add({
        id: chatId,
        title: input.slice(0, 30) || "New Chat",
        updatedAt: Date.now(),
      });
      setCurrentChatId(chatId);
    }

    const finalPrompt = input || "What do you see in this image?";
    await db.messages.add({
      chatId,
      role: "user" as const,
      content: finalPrompt,
      hasImage: !!selectedImage,
    });
    setInput("");

    // 🧠 Set thinking state before generation starts
    setIsThinking(true);
    setStreamingContent("");

    try {
      let imageContext = "";
      if (selectedImage && visionWorkerRef.current) {
        setVisionStatus("Analyzing image...");
        setVisionResults(null);
        const results = await new Promise<Record<string, any>>(
          (resolve, reject) => {
            const worker = visionWorkerRef.current!;
            worker.onmessage = (e) => {
              if (e.data.status === "complete") resolve(e.data.results || {});
              else if (e.data.status === "error") reject("Vision error");
              else setVisionStatus(e.data.message);
            };
            worker.postMessage({
              type: "analyze",
              imageData: fileInputRef.current?.dataset.base64 || selectedImage,
              tasks: visionTasks,
              options: { labels: ["a photo", "a diagram", "a screenshot", "a text document"] },
            });
          },
        );
        setVisionStatus("");
        setVisionResults(results);
        imageContext = summarizeVisionResults(results);
        if (unloadVisionAfterUse) {
          visionWorkerRef.current?.postMessage({ type: "unload" });
        }
      }

      const promptWithContext = imageContext
        ? `[System Context: The user has uploaded an image. A local vision pipeline analyzed it and produced:\n${imageContext}\nUse this context to answer the user's prompt.]\n\nUser prompt: ${finalPrompt}`
        : finalPrompt;

      setSelectedImage(null);
      const history = messages.map((msg: any) => ({
        role: msg.role,
        content: msg.content,
      }));
      const apiMessages = buildSlidingContext(
        history,
        { role: "user", content: promptWithContext },
        getContextWindowSize(),
      );

      const chunks = await engineRef.current.chat.completions.create({
        messages: apiMessages,
        temperature: 0.7,
        stream: true,
      });

      let fullReply = "";
      setStreamingContent("");
      setIsThinking(false);

      for await (const chunk of chunks) {
        if (stoppedRef.current) break;
        const delta = chunk.choices[0]?.delta?.content || "";
        fullReply += delta;
        setStreamingContent(fullReply);
      }

      // If stopped, save partial content and don't mark as error
      if (stoppedRef.current) {
        if (fullReply.trim()) {
          await db.messages.add({
            chatId,
            role: "assistant",
            content: fullReply,
            hasImage: false,
          });
          await db.chats.update(chatId, { updatedAt: Date.now() });
        }
        return;
      }

      await db.messages.add({
        chatId,
        role: "assistant",
        content: fullReply,
        hasImage: false,
      });
      await db.chats.update(chatId, { updatedAt: Date.now() });
    } catch (error: any) {
      setIsThinking(false);
      // interruptGenerate() causes an exception - don't show error if stopped
      if (stoppedRef.current) return;

      // 🪟 Handle context window exceeded
      if (
        error.name === "ContextWindowSizeExceededError" ||
        error.message?.includes("ContextWindowSizeExceeded") ||
        error.message?.includes("context window") ||
        error.message?.includes("prompt tokens exceed")
      ) {
        const contextSize = getContextWindowSize();
        showNotice(
          `⚠️ Context Window Exceeded\n\nYour conversation is too long for this model's context window.\n\nContext window: ${contextSize}\n\nSuggestions:\n1. Clear chat history and start a new conversation\n2. Delete older messages to free up context\n3. Use a model with a larger context window\n4. Switch to Cloud API mode for larger contexts\n\nError: ${error.message}`,
        );
        return;
      }

      addLog("error", "Generation error", error?.stack || String(error));
      showNotice(`Generation failed: ${error.message || "Unknown error"}`);
      await db.messages.add({
        chatId,
        role: "assistant",
        content: "Error generating response.",
        hasImage: false,
      });
    } finally {
      setIsGenerating(false);
      setVisionStatus("");
      setStreamingContent("");
    }
  };

  return (
    <div className="flex h-screen bg-[#212121] text-gray-100 font-sans selection:bg-gray-700 overflow-hidden relative">
      {/* MOBILE UNSUPPORTED OVERLAY */}
      <div className="absolute inset-0 z-[9999] flex md:hidden bg-[#212121] flex-col items-center justify-center p-8 text-center select-none">
        <div className="text-4xl font-bold tracking-tighter text-gray-200 mb-8 cursor-default">
          ODM<span className="text-gray-600">.</span>
        </div>
        <div className="bg-[#2F2F2F] p-5 rounded-3xl border border-white/10 mb-6 shadow-2xl">
          <MonitorSmartphone size={36} className="text-gray-400" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-white mb-3">
          Desktop Required
        </h2>
        <p className="text-sm text-gray-400 leading-relaxed max-w-[280px] mb-8">
          The current iteration of ODM relies on raw hardware power to run local
          AI models entirely in the browser. Mobile devices lack the required
          memory and WebGPU support.
        </p>
          {/* 🚀 NEW: Polished Developer Quote Box */}
          <div className="px-5 py-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl mb-10 max-w-[280px] shadow-inner">
            <p className="text-sm font-semibold text-emerald-400 leading-snug italic">
              "I'm busy forging the mobile experience. For now, grab a laptop."
            </p>
          </div>

        <button
          onClick={() => signOut({ callbackUrl: "/" })}
          className="flex items-center gap-2 px-6 py-3 bg-gray-100 hover:bg-white text-[#212121] rounded-full font-semibold transition-all shadow-sm"
        >
          <ArrowLeft size={18} /> Sign out & Return
        </button>
      </div>

      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-[2px] transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 transform ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"} md:relative md:translate-x-0 transition-transform duration-300 ease-in-out md:flex`}
      >
        <Sidebar
          currentChatId={currentChatId}
          onSelectChat={(id) => {
            setCurrentChatId(id);
            setIsMobileMenuOpen(false);
          }}
          useCloudApi={useCloudApi}
          setUseCloudApi={setUseCloudApi}
          apiConfigs={apiConfigs}
          activeApiConfig={activeApiConfig}
          setActiveApiConfig={setActiveApiConfig}
          setShowApiSelector={setShowApiSelector}
          setShowModelSelector={setShowModelSelector}
          runAppleDiagnostics={runAppleDiagnostics}
          setShowInsight={setShowInsight}
          showInsight={showInsight}
          onOpenLogs={() => openLogs()}
          logCount={logCount}
          onOpenStudy={() => setShowStudy(true)}
        />
      </div>

      <SettingsModal />
      <FeedbackOverlay />
      <StudyView
        open={showStudy}
        onClose={() => setShowStudy(false)}
        generate={generateStudyText}
        extractImageText={extractImageText}
      />
      <OnboardingGuide />
      <ModelInsightPanel
        showInsight={showInsight}
        setShowInsight={setShowInsight}
        useCloudApi={useCloudApi}
        activeApiConfig={activeApiConfig}
        activeModel={activeModel}
        activeModelId={activeModelId}
        isGenerating={isGenerating}
        isThinking={isThinking}
        streamingContent={streamingContent}
        messages={messages}
        pendingInput={input}
        contextWindowSize={getContextWindowSize()}
      />
      {/* SHARE MODAL UI */}
      {showShareModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-[2px] animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-[#212121] border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-white/5 bg-[#1A1A1A]">
              <h2 className="text-lg font-semibold text-white tracking-tight">
                Share Chat
              </h2>
              <button
                onClick={() => setShowShareModal(false)}
                className="p-1.5 text-gray-400 hover:text-white hover:bg-[#3F3F3F] rounded-full transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 space-y-2 bg-[#212121]">
              <button
                onClick={handleCopyLink}
                className="flex items-center justify-between w-full p-4 rounded-2xl bg-[#2F2F2F] hover:bg-[#3F3F3F] border border-white/5 transition-colors group"
              >
                <div className="flex items-center gap-3 text-gray-200">
                  <div className="p-2 bg-[#212121] rounded-lg border border-white/5 group-hover:border-white/10">
                    {shareLinkCopied ? (
                      <Check size={18} className="text-emerald-400" />
                    ) : (
                      <Link2 size={18} />
                    )}
                  </div>
                  <span className="font-medium text-sm">Copy Link</span>
                </div>
              </button>
              <button
                onClick={handleCopyText}
                className="flex items-center justify-between w-full p-4 rounded-2xl bg-[#2F2F2F] hover:bg-[#3F3F3F] border border-white/5 transition-colors group"
              >
                <div className="flex items-center gap-3 text-gray-200">
                  <div className="p-2 bg-[#212121] rounded-lg border border-white/5 group-hover:border-white/10">
                    {shareTextCopied ? (
                      <Check size={18} className="text-emerald-400" />
                    ) : (
                      <FileText size={18} />
                    )}
                  </div>
                  <span className="font-medium text-sm">Copy Text</span>
                </div>
              </button>
              <button
                onClick={handleWhatsAppShare}
                className="flex items-center justify-between w-full p-4 rounded-2xl bg-[#2F2F2F] hover:bg-[#3F3F3F] border border-white/5 transition-colors group"
              >
                <div className="flex items-center gap-3 text-gray-200">
                  <div className="p-2 bg-green-500/10 text-green-400 rounded-lg border border-green-500/20 group-hover:border-green-500/30">
                    <MessageCircle size={18} />
                  </div>
                  <span className="font-medium text-sm">WhatsApp</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🚀 NEW: THE MODEL SELECTOR MODAL */}
      {showModelSelector && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-[2px] animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-[#2F2F2F] border border-white/10 rounded-3xl shadow-2xl p-6 sm:p-8 flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="text-xl font-bold text-white mb-1">
                  Select AI Engine
                </h2>
                <p className="text-sm text-gray-400">
                  Choose a model to initialize into your browser's memory.
                </p>
              </div>
              <button
                onClick={() => setShowModelSelector(false)}
                className="p-2 text-gray-400 hover:text-white bg-[#212121] border border-white/5 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 mb-6 pr-2">
              {AVAILABLE_MODELS.map((model) => (
                <div
                  key={model.id}
                  onClick={() => setActiveModelId(model.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${activeModelId === model.id ? "bg-[#3F3F3F] border-emerald-500/50 shadow-inner" : "bg-[#212121] border-white/5 hover:border-white/20"}`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-bold text-white text-base">
                        {model.name}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 bg-gray-700 text-gray-300 rounded-full font-medium tracking-wide uppercase">
                        {model.provider}
                      </span>
                      {installedModels.includes(model.id) && (
                        <span className="text-[10px] px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full flex items-center gap-1 font-semibold uppercase tracking-wide">
                          <Check size={10} strokeWidth={3} /> Cached
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-medium text-gray-400 bg-black/40 px-2 py-1 rounded-lg shrink-0">
                        {model.size}
                      </span>
                      {installedModels.includes(model.id) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteModel(model.id);
                          }}
                          disabled={isDeletingModel}
                          className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                          title={`Delete ${model.name} from local cache`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-gray-400 leading-relaxed">
                    {model.description}
                  </p>
                </div>
              ))}
            </div>

            {/* 👁️ Vision models */}
            <div className="mt-4 pt-4 border-t border-white/5">
              <div className="flex items-center gap-2 mb-2">
                <Camera size={14} className="text-emerald-400" />
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                  Vision models
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mb-2">
                Enable the image pipelines to run on upload. They load lazily and only when used.
              </p>
              <div className="flex flex-wrap gap-2">
                {VISION_TASKS.map((task) => {
                  const enabled = visionTasks.includes(task.id);
                  return (
                    <button
                      key={task.id}
                      onClick={() =>
                        setVisionTasks(
                          enabled
                            ? visionTasks.filter((t) => t !== task.id)
                            : [...visionTasks, task.id],
                        )
                      }
                      title={task.hint}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        enabled
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          : "bg-[#212121] border-white/5 text-gray-400 hover:text-white hover:border-white/20"
                      }`}
                    >
                      {task.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {continueTarget && (
              <button
                onClick={handleContinue}
                disabled={isDeletingModel}
                className="w-full mb-3 py-3 bg-[#212121] hover:bg-[#1A1A1A] border border-emerald-500/30 text-emerald-400 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play size={16} /> Continue with {continueTarget.name}
              </button>
            )}

            <div className="flex gap-3 pt-4 border-t border-white/5">
              <button
                onClick={() => setShowModelSelector(false)}
                className="flex-1 py-3 bg-[#212121] hover:bg-[#1A1A1A] border border-white/5 text-white rounded-xl font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => startEngine(activeModelId)}
                disabled={isDeletingModel}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <DownloadCloud size={18} /> Initialize {activeModel?.name}
              </button>
            </div>

            {/* Cloud API fallback notice */}
            {apiConfigs.length > 0 && (
              <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2">
                <Key size={14} className="text-emerald-400" />
                <span className="text-xs text-emerald-300">
                  Having download issues? Use{" "}
                  <span className="font-semibold text-emerald-400 cursor-pointer hover:underline" onClick={() => {
                    setShowModelSelector(false);
                    setUseCloudApi(true);
                    setShowApiSelector(true);
                  }}>
                    Cloud API mode
                  </span>
                  instead — no model download required.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ☁️ NEW: THE API SELECTOR MODAL */}
      {showApiSelector && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-[2px] animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-[#2F2F2F] border border-white/10 rounded-3xl shadow-2xl p-6 sm:p-8 flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="text-xl font-bold text-white mb-1">
                  Select Cloud API
                </h2>
                <p className="text-sm text-gray-400">
                  Choose an API provider for cloud-based inference.
                </p>
              </div>
              <button
                onClick={() => setShowApiSelector(false)}
                className="p-2 text-gray-400 hover:text-white bg-[#212121] border border-white/5 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 mb-6 pr-2">
              {apiConfigs.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-400 text-sm mb-4">
                    No API configurations found.
                  </p>
                  <button
                    onClick={() => {
                      setShowApiSelector(false);
                    }}
                    className="text-sm bg-gray-100 hover:bg-white text-[#212121] px-4 py-2 rounded-lg font-semibold transition"
                  >
                    Go to Settings
                  </button>
                </div>
              ) : (
                apiConfigs.map((config) => (
                  <button
                    key={config.id}
                    onClick={() => {
                      setActiveApiConfig(config);
                      setShowApiSelector(false);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${activeApiConfig?.id === config.id ? "bg-[#3F3F3F] border-emerald-500/50 shadow-inner" : "bg-[#212121] border-white/5 hover:border-white/20"}`}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-bold text-white text-base">
                          {config.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 bg-gray-700 text-gray-300 rounded-full font-medium tracking-wide uppercase">
                          {config.provider}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 bg-gray-700 text-gray-300 rounded-full font-medium tracking-wide uppercase">
                          {config.model}
                        </span>
                        {config.isActive && (
                          <span className="text-[10px] px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full flex items-center gap-1 font-semibold uppercase tracking-wide">
                            <Check size={10} strokeWidth={3} /> Active
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-medium text-gray-400 bg-black/40 px-2 py-1 rounded-lg shrink-0">
                        {config.baseUrl || "Default"}
                      </span>
                    </div>
                    <p className="text-sm text-gray-400 leading-relaxed">
                      Cloud AI via {config.provider} •
                      {config.isActive ? "Currently active" : "Click to activate"}
                    </p>
                  </button>
                ))
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t border-white/5">
              <button
                onClick={() => setShowApiSelector(false)}
                className="flex-1 py-3 bg-[#212121] hover:bg-[#1A1A1A] border border-white/5 text-white rounded-xl font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowApiSelector(false);
                }}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Key size={18} /> Use Cloud API
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className={`flex-1 flex flex-col relative min-w-0 h-full w-full transition-[padding] duration-300 ${
          showInsight ? "lg:pr-[25rem]" : ""
        }`}
      >
        <header className="shrink-0 sticky top-0 w-full z-20 bg-[#212121] border-b border-white/5 relative">
          <div className="max-w-5xl mx-auto px-2 sm:px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="md:hidden p-2 -ml-1 text-gray-400 hover:text-gray-100 rounded-lg hover:bg-[#2F2F2F] transition"
              >
                <Menu size={22} />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tighter text-gray-100 leading-none mb-0.5 cursor-default">
                  ODM<span className="text-gray-500">.</span>
                </h1>
                <p className="text-[10px] sm:text-xs text-gray-400 font-medium hidden sm:block">
                  {useCloudApi
                    ? `☁️ Cloud API - ${activeApiConfig?.name || "Configuring..."}`
                    : engineRef.current
                      ? "AI Active - Secure & Local"
                      : "AI Offline"}
                </p>
              </div>
            </div>

            {/* 🚀 CENTERED ACTIVE MODEL BADGE (Now Clickable!) */}
            {engineRef.current && (
              <button
                onClick={() => setShowModelSelector(true)}
                className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center animate-in fade-in zoom-in duration-300 group outline-none"
              >
                <span className="text-[8px] sm:text-[9px] text-emerald-500/80 font-bold uppercase tracking-widest mb-1 group-hover:text-emerald-400 transition-colors">
                  Active Engine
                </span>
                <div className="flex items-center gap-1.5 bg-[#2F2F2F] group-hover:bg-[#3F3F3F] transition-colors px-3 py-1 rounded-full border border-white/5 shadow-sm cursor-pointer">
                  <Cpu size={12} className="text-emerald-400" />
                  <span className="text-[10px] sm:text-xs text-gray-200 font-medium whitespace-nowrap">
                    {activeModel?.name}
                  </span>
                  <ChevronDown
                    size={12}
                    className="text-gray-500 ml-0.5 group-hover:text-gray-300 transition-colors"
                  />
                </div>
              </button>
            )}

            <div className="flex items-center gap-1.5 sm:gap-3 relative">
              {messages.length > 0 && (
                <button
                  onClick={() => setShowShareModal(true)}
                  className="flex items-center gap-2 px-2 sm:px-3 py-1.5 sm:py-2 bg-transparent border border-white/10 rounded-lg text-sm font-medium hover:bg-[#2F2F2F] transition text-gray-100 shadow-sm"
                >
                  <Share size={16} className="text-gray-400" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2 px-2 py-1.5 bg-[#1A1A1A] border border-white/5 rounded-lg ml-0.5 sm:ml-2 min-w-[65px] sm:min-w-[85px] transition-all duration-500 shadow-inner">
                <div className="relative flex h-2 w-2 shrink-0 mt-0.5">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${isOnline ? "bg-emerald-400 animate-ping" : "bg-amber-400 animate-pulse"}`}
                  ></span>
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${isOnline ? "bg-emerald-500" : "bg-amber-500"}`}
                  ></span>
                </div>
                <div className="flex flex-col justify-center">
                  <span
                    className={`text-[8px] sm:text-[10px] font-bold uppercase tracking-wider leading-none mb-0.5 transition-colors duration-300 ${isOnline ? "text-emerald-400" : "text-amber-400"}`}
                  >
                    {isOnline ? "Online" : "Offline"}
                  </span>
                  <span className="text-[6px] sm:text-[8px] text-gray-500 leading-none transition-all duration-300 truncate hidden sm:block">
                    {isOnline ? "Sync Ready" : "Local Mode"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ☁️ Local Init Failed Banner — Prominent Cloud API Fallback */}
        {localInitFailed && (
          <div className="absolute top-28 left-1/2 -translate-x-1/2 w-[90%] max-w-md bg-red-500/10 border border-red-500/20 rounded-2xl p-6 shadow-2xl z-20 animate-in fade-in zoom-in duration-300">
            <div className="flex items-start gap-3">
              <div className="bg-red-500/20 rounded-lg p-2 shrink-0">
                <X size={20} className="text-red-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-red-300 mb-1 flex items-center gap-2">
                  <div className="flex h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                  Local Model Init Failed
                </h3>
                <p className="text-xs text-red-200/80 leading-relaxed mb-3 whitespace-pre-wrap">
                  {localInitError}
                </p>
                <div className="flex gap-2">
                  {apiConfigs.length > 0 ? (
                    <>
                      <button
                        onClick={() => {
                          setLocalInitFailed(false);
                          setUseCloudApi(true);
                          setShowApiSelector(true);
                        }}
                        className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
                      >
                        <Key size={16} />
                        <span className="hidden sm:inline">Use Cloud API</span>
                      </button>
                      <button
                        onClick={() => setLocalInitFailed(false)}
                        className="px-4 py-2.5 bg-[#1A1A1A] hover:bg-[#212121] border border-white/10 text-gray-300 rounded-xl font-medium transition-colors"
                      >
                        Dismiss
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setLocalInitFailed(false);
                          setUseCloudApi(true);
                        }}
                        className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
                      >
                        <Key size={16} />
                        <span className="hidden sm:inline">Configure Cloud API</span>
                      </button>
                      <button
                        onClick={() => setLocalInitFailed(false)}
                        className="px-4 py-2.5 bg-[#1A1A1A] hover:bg-[#212121] border border-white/10 text-gray-300 rounded-xl font-medium transition-colors"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {isEngineLoading && (
          <div className="absolute top-28 left-1/2 -translate-x-1/2 w-[90%] max-w-md bg-[#2F2F2F] border border-white/10 rounded-2xl p-6 shadow-2xl z-20 animate-in fade-in zoom-in duration-300">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-base font-semibold text-gray-100 flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-gray-400" />{" "}
                  Loading Engine
                </h3>
                <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                  {activeModel?.name} & Vision Engine
                </p>
              </div>
              <span className="text-gray-100 font-mono text-lg font-bold">
                {loadingProgress}%
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#1A1A1A] rounded-full overflow-hidden mt-4 border border-white/5">
              <div
                className="h-full bg-gray-100 transition-all duration-300"
                style={{ width: `${loadingProgress}%` }}
              />
            </div>
            <p className="text-xs font-mono text-gray-400 mt-3 truncate bg-[#212121] p-2 rounded-lg border border-white/5">
              {loadingText}
            </p>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 pt-6 pb-4 max-w-5xl w-full mx-auto scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {messages.length === 0 && !streamingContent && !isThinking && !visionStatus ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-4">
              <div className="text-5xl font-bold tracking-tighter text-gray-200 mb-2 select-none cursor-default">
                ODM<span className="text-gray-600">.</span>
              </div>
              <h2 className="text-xl font-semibold text-gray-300">
                How can I help you today?
              </h2>
              <p className="text-sm text-center font-medium">
                {useCloudApi
                  ? activeApiConfig
                    ? "Cloud API ready. Send a message to begin."
                    : "Select a cloud API configuration to begin."
                  : engineRef.current
                    ? "AI loaded. Upload an image or send a prompt."
                    : "Initialize AI engine to begin."}
              </p>
              {!useCloudApi && !engineRef.current && continueTarget && (
                <button
                  onClick={handleContinue}
                  disabled={isEngineLoading}
                  className="mt-2 flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-semibold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play size={16} />
                  Continue with {continueTarget.name}
                </button>
              )}
            </div>
          ) : (
            <>
              {!useCloudApi && !engineRef.current && continueTarget && (
                <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#1f1f1f]/95 backdrop-blur border border-white/10">
                  <span className="text-xs text-gray-400">
                    No model is loaded for this chat.
                  </span>
                  <button
                    onClick={handleContinue}
                    disabled={isEngineLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Play size={14} />
                    Continue with {continueTarget.name}
                  </button>
                </div>
              )}
              <div className="chat-scroll space-y-6">
                {messages.map((msg: any, idx: number) => (
                  <MessageItem
                    key={idx}
                    role={msg.role}
                    content={msg.content}
                    onEdit={handleEditPrompt}
                  />
                ))}

              {(isThinking || streamingContent || visionStatus) && (
                <div className="flex justify-start mb-6 w-full">
                  {/* 🧠 Thinking Indicator */}
                  {isThinking && !streamingContent && !visionStatus && (
                    <div className="px-5 py-3.5 max-w-[90%] md:max-w-[80%] bg-[#2F2F2F] border border-white/5 rounded-2xl flex items-start gap-3">
                      <div className="shrink-0 mt-1">
                        <div className="flex gap-1.5">
                          <span className="h-2.5 w-2.5 bg-emerald-400 rounded-full animate-pulse"></span>
                          <span className="h-2.5 w-2.5 bg-emerald-400/60 rounded-full animate-pulse delay-75"></span>
                          <span className="h-2.5 w-2.5 bg-emerald-400/30 rounded-full animate-pulse delay-150"></span>
                        </div>
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-emerald-300 font-medium mb-1">
                          ODM is thinking
                        </p>
                        <p className="text-xs text-gray-400">
                          Analyzing your request and preparing a response…
                        </p>
                      </div>
                    </div>
                  )}

                  {/* 💬 Streaming Response */}
                  {(streamingContent || visionStatus) && (
                    <div className="px-5 py-3.5 max-w-[90%] md:max-w-[80%] bg-[#1f1f1f] border border-white/5 rounded-2xl min-h-[80px] transition-opacity duration-300">
                      {visionStatus && (
                        <span className="text-xs text-gray-400 flex items-center gap-2 mb-2 block font-mono">
                          <Loader2 size={12} className="animate-spin" />{" "}
                          {visionStatus}
                        </span>
                      )}
                      <span className="text-gray-100 whitespace-pre-wrap break-words">
                        {streamingContent}
                        {!visionStatus && streamingContent ? (
                          <span className="text-emerald-400 animate-pulse">│</span>
                        ) : null}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <div ref={messagesEndRef} className="h-4 w-full shrink-0" />
              </div>
            </>
          )}
        </main>

        {/* --- BOTTOM INPUT BAR --- */}
        <footer className="shrink-0 w-full z-10 pb-4 sm:pb-6 pt-2 px-4 sm:px-6 bg-[#212121]">
          {/* 👁️ Vision results panel */}
          {visionResults && (
            <div className="max-w-4xl mx-auto mb-3 rounded-xl bg-[#1f1f1f] border border-white/10 overflow-hidden animate-in fade-in">
              <div className="flex items-center justify-between px-4 py-2 border-b border-white/5">
                <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                  <Camera size={14} /> Vision results
                </span>
                <button
                  onClick={() => setVisionResults(null)}
                  className="p-1 text-gray-400 hover:text-white hover:bg-white/10 rounded"
                  aria-label="Close vision results"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="p-3 space-y-2 max-h-52 overflow-y-auto">
                {Object.entries(visionResults).map(([task, value]: [string, any]) => (
                  <div key={task} className="text-xs leading-relaxed">
                    <span className="text-[10px] uppercase tracking-wider text-gray-500 font-bold mr-2">
                      {task}
                    </span>
                    {typeof value === "string" ? (
                      <span className="text-gray-200 whitespace-pre-wrap break-words">{value}</span>
                    ) : value?.error ? (
                      <span className="text-red-400">{value.error}</span>
                    ) : Array.isArray(value) ? (
                      <span className="text-gray-300">
                        {value.map((v: any, i: number) => (
                          <span
                            key={i}
                            className="inline-block mr-2 mb-1 px-2 py-0.5 rounded bg-[#2a2a2a] border border-white/5"
                          >
                            {v.label}
                            {typeof v.score === "number" ? ` · ${Math.round(v.score * 100)}%` : ""}
                          </span>
                        ))}
                      </span>
                    ) : value?.dimensions ? (
                      <span className="text-gray-300 font-mono">
                        {value.dimensions} dims · [{value.preview?.join(", ")}…]
                      </span>
                    ) : value?.note ? (
                      <span className="text-gray-300">
                        {value.note} {value.width}×{value.height}
                      </span>
                    ) : (
                      <span className="text-gray-400">{JSON.stringify(value).slice(0, 200)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* 🚀 FIX: Added smooth slide-up animation. Hidden when engineRef is null! */}
          <div
            className={`max-w-4xl mx-auto relative transform transition-all duration-700 ease-out ${
              engineRef.current || (useCloudApi && activeApiConfig)
                ? "translate-y-0 opacity-100"
                : "translate-y-24 opacity-0 pointer-events-none"
            }`}
          >
            {selectedImage && (
              <div className="absolute bottom-full mb-4 left-4 p-2 backdrop-blur-[2px] bg-[#2F2F2F] rounded-2xl border border-white/10 shadow-xl">
                <img
                  src={selectedImage}
                  alt="Preview"
                  className="h-14 w-14 object-cover rounded-lg"
                />
                <button
                  onClick={() => setSelectedImage(null)}
                  className="absolute -top-2 -right-2 bg-[#212121] hover:bg-red-500 text-white rounded-full p-1 text-xs border border-white/10"
                >
                  ✕
                </button>
              </div>
            )}

            <div
              className={`flex items-end gap-2 p-2 bg-[#2F2F2F] border rounded-3xl shadow-lg transition-colors ${engineRef.current ? "border-white/10 focus-within:border-gray-500" : "border-white/5 opacity-60"}`}
            >
              <input
                id="chat-image-upload"
                name="chat-image-upload"
                type="file"
                accept="image/*"
                ref={fileInputRef}
                onChange={handleImageUpload}
                className="hidden"
                aria-label="Upload an image"
                disabled={
                  !engineRef.current && !(useCloudApi && activeApiConfig)
                }
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={
                  !engineRef.current && !(useCloudApi && activeApiConfig)
                }
                className="p-3 mb-0.5 ml-1 text-gray-400 hover:text-gray-100 hover:bg-[#3F3F3F] rounded-full transition-all disabled:hover:bg-transparent"
              >
                <ImageIcon size={22} />
              </button>

              <textarea
                id="chat-message-input"
                name="chat-message-input"
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!isGenerating) handleSend();
                  }
                }}
                placeholder="Message ODM..."
                disabled={
                  isGenerating ||
                  (!engineRef.current && !(useCloudApi && activeApiConfig))
                }
                rows={1}
                className="flex-1 max-h-32 min-h-[44px] bg-transparent text-gray-100 placeholder-gray-500 px-2 py-3 focus:outline-none resize-none disabled:opacity-50"
              />

              {isGenerating ? (
                <button
                  onClick={handleStopGeneration}
                  className="p-3 mb-0.5 mr-1 bg-red-500/20 border border-red-500/30 text-red-400 hover:bg-red-500/30 hover:text-red-300 rounded-full transition-colors shadow-sm"
                >
                  <StopCircle size={18} className="ml-0.5" />
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={
                    (!input.trim() && !selectedImage) ||
                    isGenerating ||
                    (!engineRef.current && !(useCloudApi && activeApiConfig))
                  }
                  className="p-3 mb-0.5 mr-1 bg-gray-100 text-[#212121] rounded-full hover:bg-white disabled:opacity-50 transition-colors shadow-sm"
                >
                  <Send size={18} className="ml-0.5" />
                </button>
              )}
            </div>
            <div className="text-center mt-3">
              <span className="text-[10px] text-gray-500">
                ODM runs entirely on your device. Responses may occasionally be
                inaccurate.
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
