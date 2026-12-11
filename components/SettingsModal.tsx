"use client";

import { useUIStore } from "@/lib/store";
import {
  X,
  Database,
  Info,
  Trash2,
  HardDrive,
  Server,
  Key,
  Plus,
  Edit,
  Save,
  Check,
  Settings as SettingsIcon,
  Palette,
  Cpu,
  Shield,
  Monitor,
  Sparkles,
  RefreshCw,
  Zap,
  Camera,
} from "lucide-react";
import { db, type ApiConfig, BUILTIN_GEMINI_ID } from "@/lib/db";
import { AVAILABLE_MODELS, ENGINE_APP_CONFIG } from "@/lib/models";
import { deleteModelAllInfoInCache, hasModelInCache } from "@mlc-ai/web-llm";
import { notify, confirmDialog, addLog, useFeedbackStore } from "@/lib/feedback";
import { usePreferences, ACCENT_COLORS, type Accent } from "@/lib/preferences";
import { VISION_TASKS, VISION_MODELS } from "@/lib/vision";
import { useState, useEffect, useCallback } from "react";

type TabId = "general" | "appearance" | "models" | "providers" | "data";

const TABS: { id: TabId; label: string; icon: typeof SettingsIcon; description: string }[] = [
  { id: "general", label: "General", icon: SettingsIcon, description: "System status and overview" },
  { id: "appearance", label: "Appearance", icon: Palette, description: "Theme, motion and density" },
  { id: "models", label: "Models & Storage", icon: HardDrive, description: "Manage downloaded models" },
  { id: "providers", label: "AI Providers", icon: Server, description: "Cloud API connections" },
  { id: "data", label: "Data & Privacy", icon: Shield, description: "Local data and privacy" },
];

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i >= 3 ? 2 : 1)} ${units[i]}`;
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
        checked ? "bg-emerald-500" : "bg-[#3a3a3a]"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function SettingsModal() {
  const isSettingsOpen = useUIStore((state: any) => state.isSettingsOpen);
  const toggleSettings = useUIStore((state: any) => state.toggleSettings);

  const [activeTab, setActiveTab] = useState<TabId>("general");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletingModel, setDeletingModel] = useState<string | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [isPersisted, setIsPersisted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [installedModels, setInstalledModels] = useState<string[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);

  const [apiConfigs, setApiConfigs] = useState<ApiConfig[]>([]);
  const [geminiServer, setGeminiServer] = useState<{ configured: boolean; model: string | null }>({
    configured: false,
    model: null,
  });
  const [isAddingApi, setIsAddingApi] = useState(false);
  const [isEditingApi, setIsEditingApi] = useState<string | null>(null);
  const [apiForm, setApiForm] = useState({
    name: "",
    provider: "openai",
    apiKey: "",
    model: "",
    baseUrl: "",
    isActive: false,
  });

  const accent = usePreferences((s) => s.accent);
  const setAccent = usePreferences((s) => s.setAccent);
  const reduceMotion = usePreferences((s) => s.reduceMotion);
  const setReduceMotion = usePreferences((s) => s.setReduceMotion);
  const compact = usePreferences((s) => s.compact);
  const setCompact = usePreferences((s) => s.setCompact);
  const visionTasks = usePreferences((s) => s.visionTasks);
  const setVisionTasks = usePreferences((s) => s.setVisionTasks);
  const unloadVisionAfterUse = usePreferences((s) => s.unloadVisionAfterUse);
  const setUnloadVisionAfterUse = usePreferences((s) => s.setUnloadVisionAfterUse);

  const logCount = useFeedbackStore((s) => s.logs.length);
  const openLogs = useFeedbackStore((s) => s.openLogs);
  const clearLogs = useFeedbackStore((s) => s.clearLogs);

  const loadApiConfigs = useCallback(async () => {
    try {
      const configs = await db.apiConfigs.orderBy("createdAt").reverse().toArray();
      setApiConfigs(configs);
    } catch (e: any) {
      addLog("error", "Failed to load API configs", e?.stack || String(e));
    }
  }, []);

  const refreshStorage = useCallback(async () => {
    try {
      if ("storage" in navigator && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        setStorage({ usage: estimate.usage || 0, quota: estimate.quota || 0 });
      }
      if (navigator.storage?.persisted) {
        setIsPersisted(await navigator.storage.persisted());
      }
    } catch (e: any) {
      addLog("warn", "Could not read storage estimate", String(e));
    }
  }, []);

  const requestPersistentStorage = async () => {
    try {
      if (!navigator.storage?.persist) {
        notify("Persistent storage is not supported in this browser.", "warn");
        return;
      }
      const granted = await navigator.storage.persist();
      setIsPersisted(granted);
      await refreshStorage();
      notify(
        granted
          ? "Persistent storage granted. Your models are less likely to be evicted."
          : "Persistent storage was not granted by the browser.",
        granted ? "success" : "warn",
      );
    } catch (e: any) {
      addLog("error", "Failed to request persistent storage", e?.stack || String(e));
      notify("Could not request persistent storage.", "error");
    }
  };

  // ⚡ Performance mode: keep a single model, delete the rest
  const handleOptimizePerformance = async () => {
    if (installedModels.length <= 1) {
      notify("Only one model is downloaded already.", "info");
      return;
    }
    const ok = await confirmDialog(
      "Performance mode keeps only ONE model and deletes the others to save space and improve performance.\n\nThe most recently used model is kept if available. Continue?",
      { confirmLabel: "Optimize", danger: true },
    );
    if (!ok) return;

    const lastUsed =
      typeof window !== "undefined" ? localStorage.getItem("odm_last_model") : null;
    const keepId =
      lastUsed && installedModels.includes(lastUsed)
        ? lastUsed
        : installedModels[0];
    const toDelete = installedModels.filter((id) => id !== keepId);

    setIsDeleting(true);
    try {
      await Promise.all(
        toDelete.map((id) =>
          deleteModelAllInfoInCache(id, ENGINE_APP_CONFIG).catch((e) => {
            addLog("warn", `Failed to delete ${id}`, String(e));
          }),
        ),
      );
      setInstalledModels([keepId]);
      window.dispatchEvent(new Event("odm:modelsCleared"));
      await refreshStorage();
      const kept = AVAILABLE_MODELS.find((m) => m.id === keepId);
      notify(
        `Performance mode enabled. Kept ${kept?.name || "one model"}.`,
        "success",
      );
    } catch (e: any) {
      addLog("error", "Failed to optimize models", e?.stack || String(e));
      notify("Failed to optimize models.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const refreshInstalledModels = useCallback(async () => {
    try {
      const results = await Promise.all(
        AVAILABLE_MODELS.map(async (model) => ({
          id: model.id,
          cached: await hasModelInCache(model.id, ENGINE_APP_CONFIG).catch(() => false),
        })),
      );
      setInstalledModels(results.filter((r) => r.cached).map((r) => r.id));
    } catch (e: any) {
      addLog("warn", "Could not read installed models", String(e));
    } finally {
      setModelsLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadApiConfigs();
    refreshStorage();
    refreshInstalledModels();
    setIsOnline(navigator.onLine);
  }, [loadApiConfigs, refreshStorage, refreshInstalledModels]);

  // ☁️ Report whether the server holds a Gemini key (status only, never the key).
  useEffect(() => {
    if (!isSettingsOpen) return;
    let cancelled = false;
    fetch("/api/study")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled)
          setGeminiServer({ configured: !!d?.configured, model: d?.model || null });
      })
      .catch(() => {
        if (!cancelled) setGeminiServer({ configured: false, model: null });
      });
    return () => {
      cancelled = true;
    };
  }, [isSettingsOpen]);

  useEffect(() => {
    if (isSettingsOpen) {
      loadApiConfigs();
      refreshStorage();
      refreshInstalledModels();
    }
  }, [isSettingsOpen, loadApiConfigs, refreshStorage, refreshInstalledModels]);

  // ---------------- Models & Storage ----------------
  const handleDeleteModel = async (modelId: string) => {
    const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (!model) return;
    const ok = await confirmDialog(
      `Delete "${model.name}" from local storage?\n\nYou will need to re-download it to use it again.`,
      { confirmLabel: "Delete", danger: true },
    );
    if (!ok) return;

    setDeletingModel(modelId);
    try {
      await deleteModelAllInfoInCache(modelId, ENGINE_APP_CONFIG);
      setInstalledModels((prev) => prev.filter((id) => id !== modelId));
      window.dispatchEvent(new Event("odm:modelsCleared"));
      await refreshStorage();
      notify(`"${model.name}" deleted from local cache.`, "success");
    } catch (e: any) {
      addLog("error", `Failed to delete model ${model.name}`, e?.stack || String(e));
      notify(`Failed to delete ${model.name}: ${e?.message || e}`, "error");
    } finally {
      setDeletingModel(null);
    }
  };

  const handleDeleteAllModels = async () => {
    const ok = await confirmDialog(
      "Delete ALL downloaded AI models? You will need to re-download them to use the engine.",
      { confirmLabel: "Delete All", danger: true },
    );
    if (!ok) return;

    setIsDeleting(true);
    try {
      await Promise.all(
        AVAILABLE_MODELS.map((model) =>
          deleteModelAllInfoInCache(model.id, ENGINE_APP_CONFIG).catch((e) => {
            addLog("warn", `Failed to delete ${model.id}`, String(e));
          }),
        ),
      );
      if ("caches" in window) {
        const cacheKeys = await caches.keys();
        for (const key of cacheKeys) {
          if (key.includes("webllm") || key.includes("transformers-cache")) {
            await caches.delete(key);
          }
        }
      }
      window.dispatchEvent(new Event("odm:modelsCleared"));
      await refreshStorage();
      setInstalledModels([]);
      notify("All AI models deleted from browser storage.", "success");
    } catch (e: any) {
      addLog("error", "Failed to delete models", e?.stack || String(e));
      notify("Failed to delete models.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  // 👁️ Delete cached vision model weights (per task or all)
  const handleDeleteVisionModels = async (taskIds?: string[]) => {
    if (!("caches" in window)) {
      notify("The Cache API is unavailable in this browser.", "warn");
      return;
    }
    const ids = taskIds
      ? taskIds.flatMap((t) => VISION_MODELS[t] || [])
      : Array.from(new Set(Object.values(VISION_MODELS).flat()));
    const label = taskIds
      ? taskIds.map((t) => VISION_TASKS.find((v) => v.id === t)?.label || t).join(", ")
      : "all vision models";
    const ok = await confirmDialog(`Delete cached ${label}?\n\nThey will re-download when used again.`, {
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;

    setIsDeleting(true);
    try {
      let removed = 0;
      const keys = await caches.keys();
      for (const key of keys) {
        if (!key.toLowerCase().includes("transformers")) continue;
        const cache = await caches.open(key);
        const requests = await cache.keys();
        for (const request of requests) {
          if (ids.some((id) => request.url.includes(id))) {
            await cache.delete(request);
            removed += 1;
          }
        }
      }
      await refreshStorage();
      notify(
        removed
          ? `Deleted ${removed} vision model file${removed === 1 ? "" : "s"}.`
          : "No cached vision files were found.",
        removed ? "success" : "info",
      );
    } catch (e: any) {
      addLog("error", "Failed to delete vision models", e?.stack || String(e));
      notify("Failed to delete vision models.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  // ---------------- Data & Privacy ----------------
  const handleClearHistory = async () => {
    const ok = await confirmDialog(
      "Permanently delete ALL chat history? This action cannot be undone.",
      { confirmLabel: "Delete All", danger: true },
    );
    if (!ok) return;
    try {
      await db.messages.clear();
      await db.chats.clear();
      notify("Chat history cleared completely.", "success");
      window.location.reload();
    } catch (e: any) {
      addLog("error", "Failed to clear history", e?.stack || String(e));
      notify("Failed to delete chat history.", "error");
    }
  };

  // ---------------- AI Providers ----------------
  const handleAddApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiForm.name || !apiForm.model) {
      notify("Please fill in name and model.", "warn");
      return;
    }
    // Google configs may omit the key: the server then uses GEMINI_API_KEY.
    if (!apiForm.apiKey && apiForm.provider !== "google") {
      notify("Please fill in name, API key, and model.", "warn");
      return;
    }
    if (!apiForm.apiKey && apiForm.provider === "google" && !geminiServer.configured) {
      notify("No key entered and the server has no GEMINI_API_KEY set.", "warn");
      return;
    }
    try {
      const id = `api_${crypto.randomUUID()}`;
      const config: ApiConfig = {
        id,
        name: apiForm.name,
        provider: apiForm.provider,
        apiKey: apiForm.apiKey,
        model: apiForm.model,
        baseUrl: apiForm.baseUrl || undefined,
        isActive: apiForm.isActive,
        createdAt: Date.now(),
      };
      if (config.isActive) {
        const all = await db.apiConfigs.toArray();
        await Promise.all(all.map((c) => db.apiConfigs.update(c.id, { isActive: false })));
      }
      await db.apiConfigs.add(config);
      setApiForm({ name: "", provider: "openai", apiKey: "", model: "", baseUrl: "", isActive: false });
      setIsAddingApi(false);
      await loadApiConfigs();
      notify("API configuration saved.", "success");
    } catch (e: any) {
      addLog("error", "Failed to add API config", e?.stack || String(e));
      notify("Failed to save API configuration.", "error");
    }
  };

  const handleUpdateApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditingApi) return;
    try {
      const updateData: Partial<ApiConfig> = {
        name: apiForm.name,
        provider: apiForm.provider,
        apiKey: apiForm.apiKey,
        model: apiForm.model,
        baseUrl: apiForm.baseUrl || undefined,
        isActive: apiForm.isActive,
      };
      if (updateData.isActive) {
        const all = await db.apiConfigs.toArray();
        await Promise.all(all.map((c) => db.apiConfigs.update(c.id, { isActive: false })));
      }
      await db.apiConfigs.update(isEditingApi, updateData);
      setIsEditingApi(null);
      setApiForm({ name: "", provider: "openai", apiKey: "", model: "", baseUrl: "", isActive: false });
      await loadApiConfigs();
      notify("API configuration updated.", "success");
    } catch (e: any) {
      addLog("error", "Failed to update API config", e?.stack || String(e));
      notify("Failed to update API configuration.", "error");
    }
  };

  const handleDeleteApiConfig = async (id: string) => {
    const ok = await confirmDialog("Delete this API configuration?", {
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setIsDeleting(true);
    try {
      await db.apiConfigs.delete(id);
      await loadApiConfigs();
      notify("API configuration deleted.", "success");
    } catch (e: any) {
      addLog("error", "Failed to delete API config", e?.stack || String(e));
      notify("Failed to delete API configuration.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSetActiveApi = async (id: string) => {
    try {
      const all = await db.apiConfigs.toArray();
      await Promise.all(all.map((c) => db.apiConfigs.update(c.id, { isActive: false })));
      await db.apiConfigs.update(id, { isActive: true });
      await loadApiConfigs();
    } catch (e: any) {
      addLog("error", "Failed to set active API config", e?.stack || String(e));
    }
  };

  const handleStartEdit = (config: ApiConfig) => {
    setIsEditingApi(config.id);
    setApiForm({
      name: config.name,
      provider: config.provider,
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl || "",
      isActive: config.isActive,
    });
  };

  const cancelEdit = () => {
    setIsEditingApi(null);
    setApiForm({ name: "", provider: "openai", apiKey: "", model: "", baseUrl: "", isActive: false });
  };

  if (!isSettingsOpen) return null;

  const usagePct = storage && storage.quota ? Math.min(100, (storage.usage / storage.quota) * 100) : 0;
  const activeTabMeta = TABS.find((t) => t.id === activeTab)!;

  const apiFormFields = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="api-form-name" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Name</label>
          <input
            id="api-form-name"
            name="api-name"
            type="text"
            value={apiForm.name}
            onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
            className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all placeholder-gray-600"
            placeholder="e.g. My OpenAI"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="api-form-provider" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Provider</label>
          <select
            id="api-form-provider"
            name="api-provider"
            value={apiForm.provider}
            onChange={(e) => setApiForm({ ...apiForm, provider: e.target.value })}
            className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all"
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="google">Google</option>
            <option value="groq">Groq</option>
            <option value="custom">Custom (OpenAI-compatible)</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor="api-form-key" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">API Key</label>
        <input
          id="api-form-key"
          name="api-key"
          type="password"
          value={apiForm.apiKey}
          onChange={(e) => setApiForm({ ...apiForm, apiKey: e.target.value })}
          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all placeholder-gray-600"
          placeholder={apiForm.provider === "google" ? "Optional — uses the server key when empty" : "sk-..."}
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="api-form-model" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Model</label>
        <input
          id="api-form-model"
          name="api-model"
          type="text"
          value={apiForm.model}
          onChange={(e) => setApiForm({ ...apiForm, model: e.target.value })}
          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all placeholder-gray-600"
          placeholder="e.g. gpt-4o-mini"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="api-form-base-url" className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Base URL (optional)</label>
        <input
          id="api-form-base-url"
          name="api-base-url"
          type="text"
          value={apiForm.baseUrl}
          onChange={(e) => setApiForm({ ...apiForm, baseUrl: e.target.value })}
          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all placeholder-gray-600"
          placeholder="https://api.example.com"
        />
      </div>
      <div className="flex items-center gap-2.5 pt-1">
        <input
          id="api-form-active"
          name="api-active"
          type="checkbox"
          checked={apiForm.isActive}
          onChange={(e) => setApiForm({ ...apiForm, isActive: e.target.checked })}
          className="rounded bg-[#0a0a0a] border-white/5 text-emerald-500 focus:ring-emerald-500 h-4 w-4"
        />
        <label htmlFor="api-form-active" className="text-xs font-medium text-gray-300 cursor-pointer">Set as active API</label>
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-[2px] overflow-y-auto">
      <div
        className="w-full max-w-4xl bg-[#171717] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300"
        style={{ maxHeight: "calc(100vh - 3rem)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 border-b border-white/5 bg-[#171717]/80 shrink-0 backdrop-blur-[2px]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.15)]">
              <SettingsIcon size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Settings</h2>
              <p className="text-[11px] text-gray-500">Configure ODM to your liking</p>
            </div>
          </div>
          <button
            onClick={toggleSettings}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#212121] rounded-full transition-all duration-200"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* Tab nav */}
          <nav className="shrink-0 md:w-60 border-b md:border-b-0 md:border-r border-white/5 bg-[#141414] p-2 md:p-3 flex md:flex-col gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "text-gray-400 hover:text-white hover:bg-[#1f1f1f] border border-transparent"
                  }`}
                >
                  <Icon size={16} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-[#171717] min-h-0">
            <div className="mb-6">
              <h3 className="text-base font-bold text-white">{activeTabMeta.label}</h3>
              <p className="text-xs text-gray-500">{activeTabMeta.description}</p>
            </div>

            {/* ---------------- GENERAL ---------------- */}
            {activeTab === "general" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                      <Monitor size={14} /> Connection
                    </div>
                    <p className={`text-sm font-semibold ${isOnline ? "text-emerald-400" : "text-amber-400"}`}>
                      {isOnline ? "Online" : "Offline"}
                    </p>
                  </div>
                  <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                      <Cpu size={14} /> WebGPU
                    </div>
                    <p className="text-sm font-semibold text-gray-200">
                      {"gpu" in navigator ? "Available" : "Not detected"}
                    </p>
                  </div>
                  <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                      <Database size={14} /> Storage used
                    </div>
                    <p className="text-sm font-semibold text-gray-200">
                      {storage ? formatBytes(storage.usage) : "—"}
                    </p>
                  </div>
                  <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                      <Database size={14} /> Log entries
                    </div>
                    <p className="text-sm font-semibold text-gray-200">{logCount}</p>
                  </div>
                </div>

                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Application logs</p>
                    <p className="text-xs text-gray-500">View errors, warnings and details captured in this session.</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={clearLogs}
                      className="px-3 py-2 text-xs font-semibold bg-[#0a0a0a] border border-white/10 text-gray-300 hover:bg-[#212121] rounded-lg transition-colors"
                    >
                      Clear
                    </button>
                    <button
                      onClick={openLogs}
                      className="px-3 py-2 text-xs font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-lg transition-colors"
                    >
                      Open Logs
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-[#0a0a0a] border border-white/5 rounded-xl text-xs text-gray-500">
                  ODM · On-device models and cloud AI in one place. Preferences are stored locally in your browser.
                </div>
              </div>
            )}

            {/* ---------------- APPEARANCE ---------------- */}
            {activeTab === "appearance" && (
              <div className="space-y-4">
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                  <p className="text-sm font-medium text-white mb-1">Accent color</p>
                  <p className="text-xs text-gray-500 mb-3">Used for highlights across the interface.</p>
                  <div className="flex flex-wrap gap-3">
                    {(Object.keys(ACCENT_COLORS) as Accent[]).map((key) => {
                      const isLight = key === "white" || key === "amber";
                      return (
                        <button
                          key={key}
                          onClick={() => setAccent(key)}
                          title={key}
                          className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-110 ${
                            accent === key
                              ? key === "white"
                                ? "border-gray-400"
                                : "border-white"
                              : "border-transparent"
                          }`}
                          style={{ backgroundColor: ACCENT_COLORS[key] }}
                        >
                          {accent === key && (
                            <Check size={16} className={isLight ? "text-black" : "text-white"} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Reduce motion</p>
                    <p className="text-xs text-gray-500">Minimize animations and transitions.</p>
                  </div>
                  <Toggle checked={reduceMotion} onChange={setReduceMotion} />
                </div>

                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Compact chat</p>
                    <p className="text-xs text-gray-500">Tighter spacing between messages.</p>
                  </div>
                  <Toggle checked={compact} onChange={setCompact} />
                </div>

                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                  <div className="flex items-center gap-2 mb-3 text-xs text-gray-500">
                    <Sparkles size={14} /> Preview
                  </div>
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${ACCENT_COLORS[accent]}22`, color: ACCENT_COLORS[accent] }}
                    >
                      <Sparkles size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold" style={{ color: ACCENT_COLORS[accent] }}>
                        Accent preview
                      </p>
                      <p className="text-xs text-gray-500">This is how highlights will look.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------- MODELS & STORAGE ---------------- */}
            {activeTab === "models" && (
              <div className="space-y-4">
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-white">
                      <HardDrive size={16} className="text-emerald-400" /> Browser storage
                    </div>
                    <button
                      onClick={refreshStorage}
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-[#212121] rounded-lg transition-colors"
                      title="Refresh"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                  {storage ? (
                    <>
                      <div className="w-full h-2 bg-[#0a0a0a] rounded-full overflow-hidden border border-white/5">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${usagePct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-gray-500 mt-2">
                        <span>{formatBytes(storage.usage)} used</span>
                        <span>{formatBytes(storage.quota)} available</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-gray-500">Storage estimate unavailable in this browser.</p>
                  )}
                </div>

                {/* 💾 Persistent storage */}
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Persistent storage</p>
                    <p className="text-xs text-gray-500">
                      {isPersisted
                        ? "Granted. Your models are protected from automatic eviction."
                        : "Ask the browser to keep your models instead of evicting them. The quota itself is set by the browser and can't be raised by the app."}
                    </p>
                  </div>
                  <button
                    onClick={requestPersistentStorage}
                    disabled={isPersisted}
                    className="shrink-0 px-3 py-2 text-xs font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isPersisted ? "Enabled" : "Enable"}
                  </button>
                </div>

                {/* ⚡ Performance mode */}
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <Zap size={14} className="text-amber-400" /> Performance mode
                    </p>
                    <p className="text-xs text-gray-500">
                      Keep only one model loaded at a time and remove the others to save
                      space and improve performance.
                    </p>
                  </div>
                  <button
                    onClick={handleOptimizePerformance}
                    disabled={isDeleting || installedModels.length <= 1}
                    className="shrink-0 px-3 py-2 text-xs font-semibold bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Optimize
                  </button>
                </div>

                {/* 👁️ Vision tasks */}
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                  <p className="text-sm font-medium text-white flex items-center gap-2 mb-1">
                    <Sparkles size={14} className="text-emerald-400" /> Vision tasks
                  </p>
                  <p className="text-xs text-gray-500 mb-3">
                    Pipelines run only when enabled, loaded lazily and cached. Fewer tasks means
                    faster, lighter analysis on low-end devices.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border text-left transition-colors ${
                            enabled
                              ? "bg-emerald-500/10 border-emerald-500/20"
                              : "bg-[#0a0a0a] border-white/5 hover:border-white/10"
                          }`}
                        >
                          <span className="min-w-0">
                            <span
                              className={`block text-xs font-semibold ${
                                enabled ? "text-emerald-400" : "text-gray-300"
                              }`}
                            >
                              {task.label}
                            </span>
                            <span className="block text-[10px] text-gray-500">{task.hint}</span>
                          </span>
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              enabled
                                ? "bg-emerald-500 border-emerald-500"
                                : "border-gray-600"
                            }`}
                          >
                            {enabled && <Check size={11} className="text-gray-900" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 👁️ Vision model cache */}
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <Camera size={14} className="text-emerald-400" /> Vision model cache
                    </p>
                    <button
                      onClick={() => handleDeleteVisionModels()}
                      disabled={isDeleting}
                      className="shrink-0 px-3 py-2 text-xs font-semibold bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Delete All
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">
                    Vision weights are cached after use. Delete them to reclaim space.
                  </p>
                  <div className="flex items-center justify-between gap-3 p-2.5 mb-3 bg-[#0a0a0a] border border-white/5 rounded-lg">
                    <div>
                      <p className="text-xs font-medium text-gray-200">Unload after use</p>
                      <p className="text-[10px] text-gray-500">
                        Free vision memory when done (keeps the download cache).
                      </p>
                    </div>
                    <Toggle checked={unloadVisionAfterUse} onChange={setUnloadVisionAfterUse} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {VISION_TASKS.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 p-2.5 bg-[#0a0a0a] border border-white/5 rounded-lg"
                      >
                        <span className="text-xs text-gray-300 truncate">{task.label}</span>
                        <button
                          onClick={() => handleDeleteVisionModels([task.id])}
                          disabled={isDeleting}
                          className="shrink-0 p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors disabled:opacity-50"
                          title={`Delete ${task.label} weights`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Downloaded models</p>
                  <button
                    onClick={handleDeleteAllModels}
                    disabled={isDeleting || installedModels.length === 0}
                    className="px-3 py-2 text-xs font-semibold bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Trash2 size={14} /> {isDeleting ? "Deleting..." : "Delete All"}
                  </button>
                </div>

                <div className="space-y-2">
                  {!modelsLoaded ? (
                    <div className="flex items-center gap-2 p-4 text-xs text-gray-500">
                      <RefreshCw size={14} className="animate-spin" /> Checking downloaded models…
                    </div>
                  ) : installedModels.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center text-gray-600">
                      <HardDrive size={24} className="mb-2" />
                      <p className="text-xs font-semibold uppercase tracking-wider">No models downloaded</p>
                      <p className="text-[11px] mt-1">Select an engine in the sidebar to download one.</p>
                    </div>
                  ) : (
                    AVAILABLE_MODELS.filter((model) => installedModels.includes(model.id)).map((model) => (
                      <div
                        key={model.id}
                        className="flex items-center justify-between gap-3 p-3.5 bg-[#1f1f1f] border border-white/5 rounded-xl"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-200 truncate">{model.name}</p>
                          <p className="text-[10px] text-gray-500 uppercase tracking-wider">
                            {model.provider} • {model.size}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteModel(model.id)}
                          disabled={deletingModel === model.id || isDeleting}
                          className="shrink-0 px-3 py-2 text-xs font-semibold bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5"
                        >
                          <Trash2 size={13} />
                          {deletingModel === model.id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <p className="text-[11px] text-gray-500 leading-relaxed">
                  Deleting a model frees its storage. It will be re-downloaded automatically the next time
                  you select it.
                </p>
              </div>
            )}

            {/* ---------------- AI PROVIDERS ---------------- */}
            {activeTab === "providers" && (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    geminiServer.configured
                      ? "bg-sky-500/5 border-sky-500/20"
                      : "bg-[#1f1f1f] border-white/5"
                  }`}
                >
                  <Sparkles
                    size={18}
                    className={geminiServer.configured ? "text-sky-400 mt-0.5" : "text-gray-600 mt-0.5"}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-gray-200">
                      Gemini (Built-in)
                      {geminiServer.configured && geminiServer.model ? (
                        <span className="ml-2 font-normal text-gray-500">{geminiServer.model}</span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      {geminiServer.configured ? (
                        <>
                          Server key detected. The Study tab and cloud chat use Gemini through this
                          server — the API key stays in <code className="text-gray-400">.env.local</code>{" "}
                          and is never sent to your browser.
                        </>
                      ) : (
                        <>
                          Add <code className="text-gray-400">GEMINI_API_KEY</code> to{" "}
                          <code className="text-gray-400">.env.local</code> (or Vercel → Settings →
                          Environment Variables, then redeploy) to enable the Study tab and Gemini
                          cloud chat. See <code className="text-gray-400">.env.example</code>.
                        </>
                      )}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-tight ${
                      geminiServer.configured
                        ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                        : "bg-white/5 border border-white/10 text-gray-500"
                    }`}
                  >
                    {geminiServer.configured ? "Ready" : "Not set"}
                  </span>
                </div>

                <p className="text-xs text-gray-500">
                  Connect cloud AI providers (OpenAI, Anthropic, Groq, etc.). API keys are stored locally in
                  your browser.
                </p>

                <div className="space-y-2">
                  {apiConfigs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-6 text-center">
                      <Server size={24} className="text-gray-600 mb-2" />
                      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold">
                        No API Configurations
                      </p>
                      <p className="text-[11px] text-gray-600 mt-1">Add one to use cloud AI models</p>
                    </div>
                  ) : (
                    apiConfigs.map((config) => (
                      <div
                        key={config.id}
                        className="group flex items-center justify-between p-4 bg-[#1f1f1f] border border-white/5 rounded-xl hover:border-white/10 transition-all duration-200"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="p-2 bg-[#171717] border border-white/5 rounded-lg">
                            <Server size={16} className="text-gray-400" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-sm font-medium text-gray-200 block truncate">{config.name}</span>
                            <span className="text-[10px] text-gray-500 block uppercase tracking-wider truncate">
                              {config.provider} • {config.model}
                            </span>
                          </div>
                          {config.id === BUILTIN_GEMINI_ID && (
                            <span className="px-2.5 py-0.5 bg-sky-500/10 border border-sky-500/20 text-sky-400 rounded text-[10px] font-bold uppercase tracking-tight shrink-0">
                              Server key
                            </span>
                          )}
                          {config.isActive && (
                            <span className="px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded text-[10px] font-bold uppercase tracking-tight shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {config.id !== BUILTIN_GEMINI_ID && (
                            <button
                              onClick={() => handleStartEdit(config)}
                              className="p-1.5 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-all"
                              title="Edit"
                            >
                              <Edit size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => handleSetActiveApi(config.id)}
                            className={`p-1.5 rounded-lg transition-all ${
                              config.isActive
                                ? "text-emerald-400 bg-emerald-500/10"
                                : "text-gray-400 hover:text-white hover:bg-[#2a2a2a]"
                            }`}
                            title={config.isActive ? "Already active" : "Set as active"}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteApiConfig(config.id)}
                            disabled={isDeleting}
                            className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all disabled:opacity-50"
                            title={config.id === BUILTIN_GEMINI_ID ? "Hide (reappears while the server key is set)" : "Delete"}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {isEditingApi ? (
                  <div className="p-5 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                      <Edit size={16} className="text-emerald-400" /> Edit API Configuration
                    </h4>
                    <form onSubmit={handleUpdateApiConfig} className="space-y-3">
                      {apiFormFields}
                      <div className="flex gap-3 pt-4">
                        <button
                          type="submit"
                          className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                        >
                          <Save size={16} /> Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="flex-1 py-3 bg-[#0a0a0a] hover:bg-[#171717] border border-white/10 text-gray-300 rounded-xl font-medium transition-all"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                ) : isAddingApi ? (
                  <div className="p-5 bg-[#1f1f1f] border border-white/5 rounded-xl">
                    <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                      <Key size={16} className="text-emerald-400" /> Add New API Configuration
                    </h4>
                    <form onSubmit={handleAddApiConfig} className="space-y-3">
                      {apiFormFields}
                      <div className="flex gap-3 pt-4">
                        <button
                          type="submit"
                          className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                        >
                          <Key size={16} /> Save API Config
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsAddingApi(false)}
                          className="flex-1 py-3 bg-[#0a0a0a] hover:bg-[#171717] border border-white/10 text-gray-300 rounded-xl font-medium transition-all"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setIsAddingApi(true);
                      setApiForm({ name: "", provider: "openai", apiKey: "", model: "", baseUrl: "", isActive: false });
                    }}
                    className="w-full flex items-center justify-center gap-2.5 py-3 bg-[#1f1f1f] hover:bg-[#2a2a2a] border border-white/5 hover:border-white/10 text-gray-300 rounded-xl font-semibold transition-all"
                  >
                    <Plus size={18} className="text-emerald-400" /> Add API Configuration
                  </button>
                )}
              </div>
            )}

            {/* ---------------- DATA & PRIVACY ---------------- */}
            {activeTab === "data" && (
              <div className="space-y-4">
                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Clear chat history</p>
                    <p className="text-xs text-gray-500">Permanently wipe all conversation threads and images.</p>
                  </div>
                  <button
                    onClick={handleClearHistory}
                    className="shrink-0 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-xl text-sm font-semibold transition-all flex items-center gap-2"
                  >
                    <Trash2 size={16} /> Delete All
                  </button>
                </div>

                <div className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Clear logs</p>
                    <p className="text-xs text-gray-500">Remove all captured errors and messages from this session.</p>
                  </div>
                  <button
                    onClick={clearLogs}
                    className="shrink-0 px-4 py-2 bg-[#0a0a0a] border border-white/10 text-gray-300 hover:bg-[#212121] rounded-xl text-sm font-semibold transition-all"
                  >
                    Clear Logs
                  </button>
                </div>

                <div className="p-4 bg-[#0a0a0a] border border-white/5 rounded-xl flex items-start gap-3">
                  <Info className="text-emerald-500/60 shrink-0 mt-0.5" size={16} />
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    Your privacy is absolute. All models and chat histories are stored strictly within this
                    device&apos;s browser memory environments. API keys for cloud providers are stored locally in
                    IndexedDB and sent directly to the provider when you use cloud mode.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 sm:p-6 bg-[#171717] border-t border-white/5 flex justify-end shrink-0">
          <button
            onClick={toggleSettings}
            className="px-6 py-3 bg-gray-100 hover:bg-white text-[#171717] rounded-xl font-bold shadow-sm transition-all flex items-center gap-2"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
