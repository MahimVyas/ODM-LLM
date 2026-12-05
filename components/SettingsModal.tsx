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
  ChevronRight,
} from "lucide-react";
import { db, type ApiConfig } from "@/lib/db";
import { AVAILABLE_MODELS, ENGINE_APP_CONFIG } from "@/lib/models";
import {
  deleteModelAllInfoInCache,
} from "@mlc-ai/web-llm";
import { useState, useEffect } from "react";

export default function SettingsModal() {
  const isSettingsOpen = useUIStore((state: any) => state.isSettingsOpen);
  const toggleSettings = useUIStore((state: any) => state.toggleSettings);
  const [isDeleting, setIsDeleting] = useState(false);
  const [apiConfigs, setApiConfigs] = useState<ApiConfig[]>([]);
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

  useEffect(() => {
    loadApiConfigs();
  }, []);

  const loadApiConfigs = async () => {
    try {
      const configs = await db.apiConfigs.orderBy("createdAt").reverse().toArray();
      setApiConfigs(configs);
    } catch (e) {
      console.error("Failed to load API configs:", e);
    }
  };

  const handleClearCache = async () => {
    if (
      !confirm(
        "Are you sure you want to delete all downloaded AI models? You will need to re-download them later to use the engine.",
      )
    )
      return;

    setIsDeleting(true);
    try {
      // 🗑️ Delete each downloaded model's artifacts through the WebLLM cache layer.
      // The local engine uses the IndexedDB cache backend, so the stored model
      // weights live in IndexedDB — not in the Cache API. Deleting via the Cache
      // API alone does NOT free the real storage, which made the "Low Storage
      // Space" warning persist even after deleting every model.
      await Promise.all(
        AVAILABLE_MODELS.map((model) =>
          deleteModelAllInfoInCache(model.id, ENGINE_APP_CONFIG).catch((e) => {
            console.warn(`Failed to delete model ${model.id}:`, e);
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

      // Let the chat screen know the local models changed so it can re-scan.
      window.dispatchEvent(new Event("odm:modelsCleared"));

      alert("AI Models deleted successfully from your browser cache.");
    } catch (e) {
      console.error("Failed to clear cache:", e);
      alert("Failed to delete models.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClearHistory = async () => {
    if (
      !confirm(
        "Are you sure you want to permanently delete all chat history? This action cannot be undone.",
      )
    )
      return;

    try {
      await db.messages.clear();
      await db.chats.clear();
      alert("Chat history cleared completely.");
      window.location.reload();
    } catch (e) {
      console.error("Failed to clear history:", e);
      alert("Failed to delete chat history.");
    }
  };

  const handleAddApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiForm.name || !apiForm.apiKey || !apiForm.model) {
      alert("Please fill in name, API key, and model.");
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
      setApiForm({
        name: "",
        provider: "openai",
        apiKey: "",
        model: "",
        baseUrl: "",
        isActive: false,
      });
      setIsAddingApi(false);
      await loadApiConfigs();
    } catch (e) {
      console.error("Failed to add API config:", e);
      alert("Failed to save API configuration.");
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
      setApiForm({
        name: "",
        provider: "openai",
        apiKey: "",
        model: "",
        baseUrl: "",
        isActive: false,
      });
      await loadApiConfigs();
    } catch (e) {
      console.error("Failed to update API config:", e);
      alert("Failed to update API configuration.");
    }
  };

  const handleDeleteApiConfig = async (id: string) => {
    if (!confirm("Delete this API configuration?")) return;
    setIsDeleting(true);
    try {
      await db.apiConfigs.delete(id);
      await loadApiConfigs();
    } catch (e) {
      console.error("Failed to delete API config:", e);
      alert("Failed to delete API configuration.");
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
    } catch (e) {
      console.error("Failed to set active API config:", e);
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
    setApiForm({
      name: "",
      provider: "openai",
      apiKey: "",
      model: "",
      baseUrl: "",
      isActive: false,
    });
  };

  if (!isSettingsOpen) return null;

  const activeConfig = apiConfigs.find((c) => c.isActive);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 sm:p-8 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div
        className="w-full max-w-xl bg-[#171717] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300"
        style={{ maxHeight: "calc(100vh - 4rem)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/5 bg-[#171717]/80 shrink-0 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.15)]">
              <Database size={20} />
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">Settings</h2>
          </div>
          <button
            onClick={toggleSettings}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#212121] rounded-full transition-all duration-200"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-[#171717]">

          {/* Storage & Data Management */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <HardDrive size={14} className="text-gray-400" />
              <h3 className="text-sm font-bold text-gray-300 uppercase tracking-wider">
                Storage & Data
              </h3>
            </div>

            <div className="space-y-2">
              {/* Delete AI Models */}
              <div className="group relative p-4 bg-[#1f1f1f] border border-white/5 rounded-xl hover:border-emerald-500/30 transition-all duration-200">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="font-medium text-white block mb-1">
                      Delete AI Models
                    </span>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Clear downloaded neural network weights from your browser
                      cache to free up storage space.
                    </p>
                  </div>
                  <button
                    onClick={handleClearCache}
                    disabled={isDeleting}
                    className="shrink-0 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:text-red-300 rounded-xl text-sm font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    <Trash2 size={16} />
                    {isDeleting ? "Deleting..." : "Clear Cache"}
                  </button>
                </div>
              </div>

              {/* Clear Chat History */}
              <div className="group relative p-4 bg-[#1f1f1f] border border-white/5 rounded-xl hover:border-emerald-500/30 transition-all duration-200">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="font-medium text-white block mb-1">
                      Clear Chat History
                    </span>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Permanently wipe all conversation threads and images from
                      your local IndexedDB storage.
                    </p>
                  </div>
                  <button
                    onClick={handleClearHistory}
                    className="shrink-0 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:text-red-300 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center gap-2"
                  >
                    <Trash2 size={16} /> Delete All
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* API Configuration */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Server size={14} className="text-gray-400" />
              <h3 className="text-sm font-bold text-gray-300 uppercase tracking-wider">
                AI API Configuration
              </h3>
            </div>
            <p className="text-xs text-gray-500 mb-4">
              Connect to cloud AI providers (OpenAI, Anthropic, Groq, etc.).
              API keys are stored locally in your browser.
            </p>

            {/* API Config List */}
            <div className="space-y-2">
              {apiConfigs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <Server size={24} className="text-gray-600 mb-2" />
                  <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold">
                    No API Configurations
                  </p>
                  <p className="text-[11px] text-gray-600 mt-1">
                    Add one to use cloud AI models
                  </p>
                </div>
              ) : (
                apiConfigs.map((config) => (
                  <div
                    key={config.id}
                    className="group flex items-center justify-between p-4 bg-[#1f1f1f] border border-white/5 rounded-xl hover:border-white/10 transition-all duration-200 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-[#171717] border border-white/5 rounded-lg">
                          <Server size={16} className="text-gray-400" />
                        </div>
                        <div>
                          <span className="text-sm font-medium text-gray-200 block">
                            {config.name}
                          </span>
                          <span className="text-[10px] text-gray-500 block uppercase tracking-wider">
                            {config.provider} • {config.model}
                          </span>
                        </div>
                      </div>
                      {config.isActive && (
                        <span className="px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded text-[10px] font-bold uppercase tracking-tight">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEdit(config)}
                        className="p-1.5 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-all duration-200"
                        title="Edit"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        onClick={() => handleSetActiveApi(config.id)}
                        className={`p-1.5 rounded-lg transition-all duration-200 ${
                          config.isActive
                            ? "text-emerald-400 bg-emerald-500/10 shadow-[0_0_10px_rgba(16,185,129,0.2)]"
                            : "text-gray-400 hover:text-white hover:bg-[#2a2a2a]"
                        }`}
                        title={config.isActive ? "Already active" : "Set as active"}
                      >
                        <Check size={14} />
                      </button>
                      <button
                        onClick={() => handleDeleteApiConfig(config.id)}
                        disabled={isDeleting}
                        className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all duration-200 disabled:opacity-50"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add / Edit Form */}
            {isEditingApi ? (
              <div className="p-5 bg-[#1f1f1f] border border-white/5 rounded-xl shadow-sm">
                <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                  <Edit size={16} className="text-emerald-400" />
                  Edit API Configuration
                </h4>
                <form onSubmit={handleUpdateApiConfig} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Name
                      </label>
                      <input
                        type="text"
                        value={apiForm.name}
                        onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                        placeholder="e.g. My OpenAI"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Provider
                      </label>
                      <select
                        value={apiForm.provider}
                        onChange={(e) => setApiForm({ ...apiForm, provider: e.target.value })}
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200"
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
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      API Key
                    </label>
                    <input
                      type="password"
                      value={apiForm.apiKey}
                      onChange={(e) => setApiForm({ ...apiForm, apiKey: e.target.value })}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                      placeholder="sk-..."
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Model
                    </label>
                    <input
                      type="text"
                      value={apiForm.model}
                      onChange={(e) => setApiForm({ ...apiForm, model: e.target.value })}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                      placeholder="e.g. gpt-4o-mini"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Base URL (optional)
                    </label>
                    <input
                      type="text"
                      value={apiForm.baseUrl}
                      onChange={(e) => setApiForm({ ...apiForm, baseUrl: e.target.value })}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                      placeholder="https://api.example.com"
                    />
                  </div>
                  <div className="flex items-center gap-2.5 pt-1">
                    <input
                      type="checkbox"
                      checked={apiForm.isActive}
                      onChange={(e) => setApiForm({ ...apiForm, isActive: e.target.checked })}
                      className="rounded bg-[#0a0a0a] border-white/5 text-emerald-500 focus:ring-emerald-500 h-4 w-4"
                    />
                    <label className="text-xs font-medium text-gray-300 cursor-pointer">
                      Set as active API
                    </label>
                  </div>
                  <div className="flex gap-3 pt-4">
                    <button
                      type="submit"
                      className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all duration-200 flex items-center justify-center gap-2"
                    >
                      <Save size={16} /> Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="flex-1 py-3 bg-[#0a0a0a] hover:bg-[#171717] border border-white/10 text-gray-300 rounded-xl font-medium transition-all duration-200 flex items-center justify-center gap-2"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <>
                <button
                  onClick={() => {
                    setIsAddingApi(true);
                    setApiForm({
                      name: "",
                      provider: "openai",
                      apiKey: "",
                      model: "",
                      baseUrl: "",
                      isActive: false,
                    });
                  }}
                  className="w-full flex items-center justify-center gap-2.5 py-3 bg-[#1f1f1f] hover:bg-[#2a2a2a] border border-white/5 hover:border-white/10 text-gray-300 rounded-xl font-semibold transition-all duration-200"
                >
                  <Plus size={18} className="text-emerald-400" />
                  Add API Configuration
                </button>

                {isAddingApi && (
                  <div className="mt-4 p-5 bg-[#1f1f1f] border border-white/5 rounded-xl shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                      <Key size={16} className="text-emerald-400" />
                      Add New API Configuration
                    </h4>
                    <form onSubmit={handleAddApiConfig} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            Name
                          </label>
                          <input
                            type="text"
                            value={apiForm.name}
                            onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
                            className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                            placeholder="e.g. My OpenAI"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            Provider
                          </label>
                          <select
                            value={apiForm.provider}
                            onChange={(e) => setApiForm({ ...apiForm, provider: e.target.value })}
                            className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200"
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
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          API Key
                        </label>
                        <input
                          type="password"
                          value={apiForm.apiKey}
                          onChange={(e) => setApiForm({ ...apiForm, apiKey: e.target.value })}
                          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                          placeholder="sk-..."
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Model
                        </label>
                        <input
                          type="text"
                          value={apiForm.model}
                          onChange={(e) => setApiForm({ ...apiForm, model: e.target.value })}
                          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                          placeholder="e.g. gpt-4o-mini"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Base URL (optional)
                        </label>
                        <input
                          type="text"
                          value={apiForm.baseUrl}
                          onChange={(e) => setApiForm({ ...apiForm, baseUrl: e.target.value })}
                          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500 transition-all duration-200 placeholder-gray-600"
                          placeholder="https://api.example.com"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 pt-1">
                        <input
                          type="checkbox"
                          checked={apiForm.isActive}
                          onChange={(e) => setApiForm({ ...apiForm, isActive: e.target.checked })}
                          className="rounded bg-[#0a0a0a] border-white/5 text-emerald-500 focus:ring-emerald-500 h-4 w-4"
                        />
                        <label className="text-xs font-medium text-gray-300 cursor-pointer">
                          Set as active API
                        </label>
                      </div>
                      <div className="flex gap-3 pt-4">
                        <button
                          type="submit"
                          className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all duration-200 flex items-center justify-center gap-2"
                        >
                          <Key size={16} /> Save API Config
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsAddingApi(false)}
                          className="flex-1 py-3 bg-[#0a0a0a] hover:bg-[#171717] border border-white/10 text-gray-300 rounded-xl font-medium transition-all duration-200 flex items-center justify-center gap-2"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Privacy Note */}
          <div className="p-5 bg-[#0a0a0a] border border-white/5 rounded-xl shadow-inner flex items-start gap-3">
            <Info className="text-emerald-500/60 shrink-0 mt-0.5" size={16} />
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Your privacy is absolute. All models and chat histories are stored
              strictly within this device&apos;s browser memory environments. API
              keys for cloud providers are stored locally in IndexedDB and sent
              directly to the provider when you use cloud mode.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 sm:p-8 bg-[#171717] border-t border-white/5 flex justify-end shrink-0">
          <button
            onClick={toggleSettings}
            className="px-6 py-3 bg-gray-100 hover:bg-white text-[#171717] rounded-xl font-bold shadow-[0_0_15px_rgba(255,255,255,0.05)] transition-all duration-200 flex items-center gap-2"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
