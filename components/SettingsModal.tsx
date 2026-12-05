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
      if ("caches" in window) {
        const cacheKeys = await caches.keys();
        for (const key of cacheKeys) {
          if (key.includes("webllm") || key.includes("transformers-cache")) {
            await caches.delete(key);
          }
        }
      }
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
    <div className="fixed inset-0 z-[100] overflow-y-auto p-4 sm:p-6 bg-black/80 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl bg-[#212121] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200"
        style={{ maxHeight: "calc(100vh - 2rem)" }}
      >
        {/* Header (fixed at top) */}
        <div className="flex items-center justify-between p-6 border-b border-white/5 bg-[#1A1A1A] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#2F2F2F] text-gray-100 rounded-xl border border-white/10">
              <Database size={20} />
            </div>
            <h2 className="text-xl font-semibold text-white tracking-tight">Settings</h2>
          </div>
          <button
            onClick={toggleSettings}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#3F3F3F] rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content (scrollable middle section) */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-[#212121]">

          {/* Storage & Data Management */}
          <div>
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4">
              <HardDrive size={14} /> Storage & Data Management
            </h3>

            <div className="space-y-3">
              {/* Delete AI Models */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-[#2F2F2F] border border-white/5 rounded-2xl gap-4">
                <div>
                  <span className="font-medium text-gray-200 block mb-1">
                    Delete AI Models
                  </span>
                  <span className="text-xs text-gray-400 leading-relaxed max-w-sm block">
                    Clear downloaded neural network weights from your browser cache to free up system storage.
                  </span>
                </div>
                <button
                  onClick={handleClearCache}
                  disabled={isDeleting}
                  className="shrink-0 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-xl text-sm font-semibold transition flex items-center gap-2 disabled:opacity-50"
                >
                  <Trash2 size={16} />
                  {isDeleting ? "Deleting..." : "Clear Cache"}
                </button>
              </div>

              {/* Clear Chat History */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-[#2F2F2F] border border-white/5 rounded-2xl gap-4">
                <div>
                  <span className="font-medium text-gray-200 block mb-1">
                    Clear Chat History
                  </span>
                  <span className="text-xs text-gray-400 leading-relaxed max-w-sm block">
                    Permanently wipe all conversation threads and images from your local IndexedDB storage.
                  </span>
                </div>
                <button
                  onClick={handleClearHistory}
                  className="shrink-0 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-xl text-sm font-semibold transition flex items-center gap-2"
                >
                  <Trash2 size={16} /> Delete All
                </button>
              </div>
            </div>
          </div>

          {/* API Configuration */}
          <div>
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4">
              <Server size={14} /> AI API Configuration
            </h3>
            <p className="text-xs text-gray-500 mb-4">
              Connect to cloud AI providers (OpenAI, Anthropic, Groq, etc.) when
              you don't want to run models locally. API keys are stored locally
              in your browser's IndexedDB.
            </p>

            {/* API Config List */}
            <div className="space-y-2 mb-4">
              {apiConfigs.length === 0 ? (
                <div className="text-xs text-gray-500 text-center py-4">
                  No API configurations yet. Add one below to use cloud models.
                </div>
              ) : (
                apiConfigs.map((config) => (
                  <div
                    key={config.id}
                    className="flex items-center justify-between p-3 bg-[#2F2F2F] border border-white/5 rounded-xl"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className="flex items-center gap-2">
                        <Server size={14} className="text-gray-400" />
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
                        <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded text-[10px] font-semibold uppercase">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEdit(config)}
                        className="p-1.5 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded transition-colors"
                        title="Edit"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        onClick={() => handleSetActiveApi(config.id)}
                        className={`p-1.5 rounded transition-colors ${
                          config.isActive
                            ? "text-emerald-400 bg-emerald-500/10"
                            : "text-gray-400 hover:text-white hover:bg-[#3F3F3F]"
                        }`}
                        title={config.isActive ? "Set as active" : "Set as active"}
                      >
                        <Check size={14} />
                      </button>
                      <button
                        onClick={() => handleDeleteApiConfig(config.id)}
                        disabled={isDeleting}
                        className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors disabled:opacity-50"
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
              <div className="p-4 bg-[#2F2F2F] border border-white/5 rounded-xl">
                <h4 className="text-sm font-semibold text-white mb-3">Edit API Configuration</h4>
                <form onSubmit={handleUpdateApiConfig} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                        Name
                      </label>
                      <input
                        type="text"
                        value={apiForm.name}
                        onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
                        className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                        placeholder="e.g. My OpenAI"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                        Provider
                      </label>
                      <select
                        value={apiForm.provider}
                        onChange={(e) => setApiForm({ ...apiForm, provider: e.target.value })}
                        className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                      >
                        <option value="openai">OpenAI</option>
                        <option value="anthropic">Anthropic</option>
                        <option value="google">Google</option>
                        <option value="groq">Groq</option>
                        <option value="custom">Custom (OpenAI-compatible)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                      API Key
                    </label>
                    <input
                      type="password"
                      value={apiForm.apiKey}
                      onChange={(e) => setApiForm({ ...apiForm, apiKey: e.target.value })}
                      className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                      placeholder="sk-..."
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                      Model
                    </label>
                    <input
                      type="text"
                      value={apiForm.model}
                      onChange={(e) => setApiForm({ ...apiForm, model: e.target.value })}
                      className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                      placeholder="e.g. gpt-4o-mini"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                      Base URL (optional)
                    </label>
                    <input
                      type="text"
                      value={apiForm.baseUrl}
                      onChange={(e) => setApiForm({ ...apiForm, baseUrl: e.target.value })}
                      className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                      placeholder="https://api.example.com"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={apiForm.isActive}
                      onChange={(e) => setApiForm({ ...apiForm, isActive: e.target.checked })}
                      className="rounded bg-[#1A1A1A] border-white/5 text-emerald-500 focus:ring-emerald-500"
                    />
                    <label className="text-xs text-gray-400">Set as active API</label>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="submit"
                      className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-semibold transition-colors"
                    >
                      <Save size={16} /> Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="py-2 bg-[#1A1A1A] hover:bg-[#2F2F2F] border border-white/5 text-gray-300 rounded-xl font-medium transition-colors"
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
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#2F2F2F] hover:bg-[#3F3F3F] border border-white/5 text-gray-300 rounded-xl font-medium transition-colors"
                >
                  <Plus size={16} /> Add API Configuration
                </button>

                {isAddingApi && (
                  <div className="mt-3 p-4 bg-[#2F2F2F] border border-white/5 rounded-xl">
                    <h4 className="text-sm font-semibold text-white mb-3">Add New API Configuration</h4>
                    <form onSubmit={handleAddApiConfig} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={apiForm.name}
                            onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
                            className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                            placeholder="e.g. My OpenAI"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                            Provider
                          </label>
                          <select
                            value={apiForm.provider}
                            onChange={(e) => setApiForm({ ...apiForm, provider: e.target.value })}
                            className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                          >
                            <option value="openai">OpenAI</option>
                            <option value="anthropic">Anthropic</option>
                            <option value="google">Google</option>
                            <option value="groq">Groq</option>
                            <option value="custom">Custom (OpenAI-compatible)</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                          API Key
                        </label>
                        <input
                          type="password"
                          value={apiForm.apiKey}
                          onChange={(e) => setApiForm({ ...apiForm, apiKey: e.target.value })}
                          className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                          placeholder="sk-..."
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                          Model
                        </label>
                        <input
                          type="text"
                          value={apiForm.model}
                          onChange={(e) => setApiForm({ ...apiForm, model: e.target.value })}
                          className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                          placeholder="e.g. gpt-4o-mini"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-gray-400 uppercase block mb-1">
                          Base URL (optional)
                        </label>
                        <input
                          type="text"
                          value={apiForm.baseUrl}
                          onChange={(e) => setApiForm({ ...apiForm, baseUrl: e.target.value })}
                          className="w-full bg-[#1A1A1A] border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50"
                          placeholder="https://api.example.com"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={apiForm.isActive}
                          onChange={(e) => setApiForm({ ...apiForm, isActive: e.target.checked })}
                          className="rounded bg-[#1A1A1A] border-white/5 text-emerald-500 focus:ring-emerald-500"
                        />
                        <label className="text-xs text-gray-400">Set as active API</label>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button
                          type="submit"
                          className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-semibold transition-colors"
                        >
                          <Key size={16} /> Save API Config
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsAddingApi(false)}
                          className="py-2 bg-[#1A1A1A] hover:bg-[#2F2F2F] border border-white/5 text-gray-300 rounded-xl font-medium transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Privacy Note */}
          <div className="p-4 bg-[#1A1A1A] border border-white/5 rounded-xl flex gap-3 shadow-inner">
            <Info className="text-emerald-500/70 shrink-0 mt-0.5" size={16} />
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Your privacy is absolute. All models and chat histories are stored
              strictly within this device's browser memory environments. API keys
              for cloud providers are stored locally in IndexedDB and sent
              directly to the provider when you use cloud mode.
            </p>
          </div>
        </div>

        {/* Footer (fixed at bottom) */}
        <div className="p-6 sm:p-8 bg-[#1A1A1A] border-t border-white/5 flex justify-end shrink-0">
          <button
            onClick={toggleSettings}
            className="px-6 py-2.5 bg-gray-100 hover:bg-white text-[#212121] rounded-xl font-semibold transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
