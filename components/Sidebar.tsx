"use client";

import { db } from "@/lib/db";
import { useUIStore } from "@/lib/store";
import { useLiveQuery } from "dexie-react-hooks";
import { useSession, signIn, signOut } from "next-auth/react";
import { memo, useState, useEffect } from "react";
import {
  MessageSquare,
  Plus,
  Settings,
  User,
  Trash2,
  LogOut,
  LogIn,
  MessageSquareHeart,
  X,
  Send,
  Cloud,
  Key,
  Cpu,
  Brain,
  DownloadCloud,
  Terminal,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { notify, confirmDialog, addLog } from "@/lib/feedback";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const Sidebar = memo(function Sidebar({
  currentChatId,
  onSelectChat,
  useCloudApi,
  setUseCloudApi,
  apiConfigs,
  activeApiConfig,
  setActiveApiConfig,
  setShowApiSelector,
  setShowModelSelector,
  runAppleDiagnostics,
  setShowInsight,
  showInsight,
  onOpenLogs,
  logCount,
  onOpenStudy,
}: {
  currentChatId: string | null;
  onSelectChat: (id: string | null) => void;
  useCloudApi: boolean;
  setUseCloudApi: (v: boolean) => void;
  apiConfigs: any[];
  activeApiConfig: any | null;
  setActiveApiConfig: (c: any | null) => void;
  setShowApiSelector: (v: boolean) => void;
  setShowModelSelector: (v: boolean) => void;
  runAppleDiagnostics: () => void;
  setShowInsight: (v: boolean) => void;
  showInsight: boolean;
  onOpenLogs: () => void;
  logCount: number;
  onOpenStudy: () => void;
}) {
  const { data: session } = useSession();
  const toggleSettings = useUIStore((state: any) => state.toggleSettings);

  // 🚀 Feedback Drawer States
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [feedbackName, setFeedbackName] = useState("");
  const [feedbackEmail, setFeedbackEmail] = useState("");
  const [feedbackText, setFeedbackText] = useState("");

  // Auto-fill name and email if logged in
  useEffect(() => {
    if (session?.user) {
      setFeedbackName(session.user.name || "");
      setFeedbackEmail(session.user.email || "");
    }
  }, [session]);

  const chats = useLiveQuery(
    () => db.chats.orderBy("updatedAt").reverse().toArray(),
    [],
  );

  const deleteChat = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirmDialog("Delete this chat?\n\nThis cannot be undone.", {
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) {
      try {
        await db.chats.delete(id);
        await db.messages.where("chatId").equals(id).delete();
        if (currentChatId === id) {
          onSelectChat(null);
        }
      } catch (err: any) {
        addLog("error", "Failed to delete chat", err?.stack || String(err));
        notify("Failed to delete chat.", "error");
      }
    }
  };

  // Calculate word count
  const wordCount = feedbackText.trim().split(/\s+/).filter((word) => word.length > 0).length;

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (wordCount > 500) {
      notify("Please keep your feedback under 500 words.", "warn");
      return;
    }
    
    // Construct the email parameters
    const subject = encodeURIComponent(`ODM App Feedback from ${feedbackName}`);
    const body = encodeURIComponent(`Name: ${feedbackName}\nEmail: ${feedbackEmail}\n\nFeedback:\n${feedbackText}`);
    
    // Trigger the mailto link
    window.location.href = `mailto:mahimvyas205@gmail.com?subject=${subject}&body=${body}`;
    
    // Close and reset
    setIsFeedbackOpen(false);
    setFeedbackText("");
  };

  return (
    <aside
      className={cn(
        "relative h-full bg-[#171717] border-r border-white/5 shadow-2xl md:shadow-none transition-all duration-500 ease-in-out overflow-hidden shrink-0",
        // 🚀 Smoothly expands the sidebar width to push the main chat over
        isCollapsed
          ? "w-[68px]"
          : isFeedbackOpen
            ? "w-[100vw] sm:w-[600px] md:w-[660px] lg:w-[800px]"
            : "w-[260px]"
      )}
    >
      {isCollapsed ? (
        // --- COLLAPSED RAIL (icons only) ---
        <div className="absolute inset-y-0 left-0 w-[68px] flex flex-col items-center h-full py-4 gap-2">
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-2 mb-2 text-gray-400 hover:text-white hover:bg-[#2F2F2F] rounded-lg transition-colors"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <ChevronRight size={18} />
          </button>

          <button
            onClick={() => onSelectChat(null)}
            className="p-2.5 bg-gray-100 hover:bg-white text-[#171717] rounded-xl shadow-sm transition-colors"
            title="New Chat"
            aria-label="New Chat"
          >
            <Plus size={18} />
          </button>

          <button
            onClick={() => {
              setUseCloudApi(!useCloudApi);
              if (useCloudApi) setShowApiSelector(true);
            }}
            className={cn(
              "p-2.5 rounded-xl transition-colors",
              useCloudApi
                ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                : "bg-[#212121] border border-white/5 text-gray-400 hover:text-white hover:bg-[#2F2F2F]"
            )}
            title={useCloudApi ? "Cloud API (On)" : "Cloud API (Off)"}
            aria-label="Toggle Cloud API"
          >
            <Cloud size={18} />
          </button>

          <button
            onClick={() => setShowModelSelector(true)}
            className="p-2.5 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors"
            title="Select AI Engine"
            aria-label="Select AI Engine"
          >
            <DownloadCloud size={18} className="text-emerald-400" />
          </button>

          <button
            onClick={() => runAppleDiagnostics()}
            className="p-2.5 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors"
            title="Test GPU"
            aria-label="Test GPU"
          >
            <Cpu size={18} className="text-red-400" />
          </button>

          <button
            onClick={() => setShowInsight(!showInsight)}
            className={cn(
              "p-2.5 rounded-xl transition-colors",
              showInsight
                ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                : "bg-[#212121] border border-white/5 text-gray-400 hover:text-white hover:bg-[#2F2F2F]"
            )}
            title="Model Insight"
            aria-label="Model Insight"
          >
            <Brain size={18} />
          </button>

          <button
            onClick={() => onOpenLogs()}
            className="relative p-2.5 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors"
            title="Logs"
            aria-label="Logs"
          >
            <Terminal size={18} className="text-amber-400" />
            {logCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 flex items-center justify-center text-[9px] font-bold bg-amber-500 text-black rounded-full">
                {logCount > 99 ? "99+" : logCount}
              </span>
            )}
          </button>

          <button
            onClick={() => onOpenStudy()}
            className="p-2.5 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors"
            title="Study"
            aria-label="Study"
          >
            <GraduationCap size={18} className="text-emerald-400" />
          </button>

          <div className="flex-1" />

          <button
            onClick={toggleSettings}
            className="p-2.5 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-gray-200 transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={18} />
          </button>

          {session ? (
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="p-2.5 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-red-400 transition-colors"
              title="Log Out"
              aria-label="Log Out"
            >
              <LogOut size={18} />
            </button>
          ) : (
            <button
              onClick={() => signIn("google", { callbackUrl: "/chat" })}
              className="p-2.5 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-gray-200 transition-colors"
              title="Sign In"
              aria-label="Sign In"
            >
              <LogIn size={18} />
            </button>
          )}
        </div>
      ) : (
      <>
      {/* --- LEFT PANE (Original Sidebar, Always 260px) --- */}
      <div className="absolute inset-y-0 left-0 w-[260px] flex flex-col h-full p-3 sm:p-4">
        {/* 🗂️ Collapse button */}
        <div className="flex items-center justify-end mb-2">
          <button
            onClick={() => {
              setIsCollapsed(true);
              setIsFeedbackOpen(false);
            }}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2F2F2F] rounded-lg transition-colors"
            title="Minimize sidebar"
            aria-label="Minimize sidebar"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
        {/* New Chat Button */}
        <button
          onClick={() => {
            onSelectChat(null);
            setIsFeedbackOpen(false);
          }}
          className="flex items-center justify-between w-full p-3 rounded-xl bg-gray-100 hover:bg-white text-[#171717] font-semibold transition-colors mb-6 shadow-sm"
        >
          <span className="flex items-center gap-2">
            <Plus size={18} />
            New Chat
          </span>
        </button>

        {/* ☁️ Cloud API Toggle */}
        <button
          onClick={() => {
            setUseCloudApi(!useCloudApi);
            if (useCloudApi) setShowApiSelector(true);
          }}
          className={`flex items-center justify-between w-full p-3 rounded-xl transition-colors mb-6 ${
            useCloudApi
              ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
              : "bg-[#212121] border border-white/5 text-gray-400 hover:text-white hover:bg-[#2F2F2F]"
          }`}
        >
          <span className="flex items-center gap-2">
            <Cloud size={18} />
            {useCloudApi ? "Cloud API (On)" : "Cloud API (Off)"}
          </span>
          {useCloudApi && activeApiConfig && (
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">
              {activeApiConfig.name}
            </span>
          )}
          {useCloudApi && !activeApiConfig && apiConfigs.length > 0 && (
            <span className="text-[10px] bg-white/10 text-gray-300 px-2 py-0.5 rounded-full">
              Select API
            </span>
          )}
        </button>

        {useCloudApi && !activeApiConfig && apiConfigs.length > 0 && (
          <button
            onClick={() => setShowApiSelector(true)}
            className="w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 text-sm mb-6 hover:text-white hover:bg-[#2F2F2F] transition-colors flex items-center justify-center gap-2"
          >
            <Key size={16} /> Select API Provider
          </button>
        )}

        {useCloudApi && apiConfigs.length === 0 && (
          <button
            onClick={() => setShowApiSelector(true)}
            className="w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 text-sm mb-6 hover:text-white hover:bg-[#2F2F2F] transition-colors flex items-center justify-center gap-2"
          >
            <Key size={16} /> Configure API
          </button>
        )}

        {/* ⚙️ Local Engine / GPU Tools (moved from top navbar) */}
        <button
          onClick={() => {
            setShowModelSelector(true);
            setIsFeedbackOpen(false);
          }}
          className="flex items-center justify-between w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors mb-3"
        >
          <span className="flex items-center gap-2">
            <DownloadCloud size={18} className="text-emerald-400" />
            <span className="text-sm font-medium">Select AI Engine</span>
          </span>
        </button>

        <button
          onClick={() => runAppleDiagnostics()}
          className="flex items-center justify-between w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors mb-3"
        >
          <span className="flex items-center gap-2">
            <Cpu size={18} className="text-red-400" />
            <span className="text-sm font-medium">Test GPU</span>
          </span>
        </button>

        <button
          onClick={() => {
            setShowInsight(!showInsight);
            setIsFeedbackOpen(false);
          }}
          className={`flex items-center justify-between w-full p-3 rounded-xl transition-colors mb-3 ${
            showInsight
              ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
              : "bg-[#212121] border border-white/5 text-gray-400 hover:text-white hover:bg-[#2F2F2F]"
          }`}
        >
          <span className="flex items-center gap-2">
            <Brain size={18} />
            <span className="text-sm font-medium">Model Insight</span>
          </span>
        </button>

        <button
          onClick={() => {
            onOpenLogs();
            setIsFeedbackOpen(false);
          }}
          className="flex items-center justify-between w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors mb-3"
        >
          <span className="flex items-center gap-2">
            <Terminal size={18} className="text-amber-400" />
            <span className="text-sm font-medium">Logs</span>
          </span>
          {logCount > 0 && (
            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-semibold">
              {logCount}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            onOpenStudy();
            setIsFeedbackOpen(false);
          }}
          className="flex items-center justify-between w-full p-3 rounded-xl bg-[#212121] border border-white/5 text-gray-300 hover:text-white hover:bg-[#2F2F2F] transition-colors mb-3"
        >
          <span className="flex items-center gap-2">
            <GraduationCap size={18} className="text-emerald-400" />
            <span className="text-sm font-medium">Study</span>
          </span>
        </button>

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
          <h2 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider px-3 mb-3">
            Recent
          </h2>
          {chats?.map((chat) => (
            <div
              key={chat.id}
              onClick={() => {
                onSelectChat(chat.id);
                setIsFeedbackOpen(false);
              }}
              className={cn(
                "group flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors",
                currentChatId === chat.id && !isFeedbackOpen
                  ? "bg-[#2F2F2F] text-gray-100 shadow-sm"
                  : "text-gray-400 hover:bg-[#212121] hover:text-gray-200",
              )}
            >
              <MessageSquare size={16} />
              <span className="flex-1 truncate text-sm font-medium">
                {chat.title}
              </span>
              <button
                onClick={(e) => deleteChat(chat.id, e)}
                className="opacity-0 md:group-hover:opacity-100 opacity-100 p-1 hover:text-red-400 transition-opacity"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        {/* Bottom Profile/Settings */}
        <div className="pt-4 mt-4 border-t border-white/5 flex flex-col gap-1">
          {session && (
            <div className="flex items-center gap-3 w-full p-2 mb-2 rounded-xl text-gray-400">
              {session.user?.image ? (
                <img
                  src={session.user.image}
                  className="w-8 h-8 rounded-full border border-white/10"
                  alt="Avatar"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#2F2F2F] flex items-center justify-center text-gray-400 border border-white/10">
                  <User size={18} />
                </div>
              )}
              <span className="flex-1 text-sm font-medium truncate text-gray-200">
                {session.user?.name}
              </span>
            </div>
          )}

          {/* 🚀 New Feedback Button */}
          <button
            onClick={() => setIsFeedbackOpen(true)}
            className={cn(
              "flex items-center gap-3 w-full p-3 rounded-xl transition-colors",
              isFeedbackOpen 
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                : "text-gray-400 hover:bg-[#212121] hover:text-emerald-400"
            )}
          >
            <MessageSquareHeart size={18} />
            <span className="text-sm font-medium">Send Feedback</span>
          </button>

          <button
            onClick={toggleSettings}
            className="flex items-center gap-3 w-full p-3 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-gray-200 transition-colors"
          >
            <Settings size={18} />
            <span className="text-sm font-medium">Settings</span>
          </button>

          {session ? (
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="flex items-center gap-3 w-full p-3 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-red-400 transition-colors"
            >
              <LogOut size={18} />
              <span className="text-sm font-medium">Log Out</span>
            </button>
          ) : (
            <button
              onClick={() => signIn("google", { callbackUrl: "/chat" })}
              className="flex items-center gap-3 w-full p-3 rounded-xl text-gray-400 hover:bg-[#212121] hover:text-gray-200 transition-colors"
            >
              <LogIn size={18} />
              <span className="text-sm font-medium">Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* --- RIGHT PANE (Feedback Form, Slides In) --- */}
      <div
        className={cn(
          "absolute inset-y-0 right-0 h-full bg-[#1A1A1A] flex flex-col transition-transform duration-500 ease-in-out z-10 w-full sm:w-[calc(100%-260px)] sm:border-l border-white/5",
          isFeedbackOpen 
            ? "translate-x-0 shadow-[-20px_0_40px_rgba(0,0,0,0.5)] sm:shadow-none" 
            : "translate-x-full"
        )}
      >
        <div className="flex items-center justify-between p-5 border-b border-white/5 bg-[#171717] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 shadow-inner">
              <MessageSquareHeart size={20} />
            </div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Share Feedback</h2>
          </div>
          <button 
            onClick={() => setIsFeedbackOpen(false)}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#2F2F2F] rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#1A1A1A]">
          <form onSubmit={handleFeedbackSubmit} className="p-6 space-y-6 max-w-xl mx-auto">
            
            <p className="text-sm text-gray-400 leading-relaxed mb-2">
              Found a bug, want a new feature, or just want to say hi? Your feedback goes directly to my inbox and helps improve ODM.
            </p>

            <div className="space-y-4">
              <div>
                <label htmlFor="feedback-name" className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 block">Name</label>
                <input
                  id="feedback-name"
                  name="feedback-name"
                  type="text"
                  required
                  value={feedbackName}
                  onChange={(e) => setFeedbackName(e.target.value)}
                  className="w-full bg-[#212121] border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50 transition-colors shadow-inner"
                  placeholder="Your Name"
                />
              </div>
              
              <div>
                <label htmlFor="feedback-email" className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 block">Email</label>
                <input
                  id="feedback-email"
                  name="feedback-email"
                  type="email"
                  required
                  value={feedbackEmail}
                  onChange={(e) => setFeedbackEmail(e.target.value)}
                  className="w-full bg-[#212121] border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50 transition-colors shadow-inner"
                  placeholder="your@email.com"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="feedback-message" className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">Feedback</label>
                  <span className={cn(
                    "text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border",
                    wordCount > 500 
                      ? "bg-red-500/10 text-red-400 border-red-500/20" 
                      : "bg-[#212121] text-gray-500 border-white/10"
                  )}>
                    {wordCount} / 500 words
                  </span>
                </div>
                <textarea
                  id="feedback-message"
                  name="feedback-message"
                  required
                  rows={6}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  className="w-full bg-[#212121] border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-100 focus:outline-none focus:border-emerald-500/50 transition-colors resize-none shadow-inner"
                  placeholder="Tell us what you think..."
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={wordCount === 0 || wordCount > 500}
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={18} /> Send via Email Client
              </button>
              <p className="text-center text-[10px] text-gray-500 mt-3">
                This will securely open your default email app.
              </p>
            </div>
          </form>
        </div>
      </div>
      </>
      )}

    </aside>
  );
});

export default Sidebar;