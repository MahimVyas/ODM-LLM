"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookOpen,
  Folder,
  FolderOpen,
  FileText,
  Plus,
  Trash2,
  Upload,
  X,
  Loader2,
  Check,
  ChevronRight,
  GraduationCap,
  Play,
  History,
  ClipboardCheck,
} from "lucide-react";
import { db, type StudyTest, type StudyQuestion } from "@/lib/db";
import { notify, confirmDialog, addLog } from "@/lib/feedback";
import { extractTextFromFile } from "@/lib/file-parsers";

function extractJson(raw: string): any {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON array found in response");
  return JSON.parse(raw.slice(start, end + 1));
}

export default function StudyView({
  open,
  onClose,
  generate,
  extractImageText,
}: {
  open: boolean;
  onClose: () => void;
  generate: (prompt: string) => Promise<string>;
  extractImageText?: (file: File) => Promise<string>;
}) {
  const [activeTab, setActiveTab] = useState<"library" | "tests">("library");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderSubject, setNewFolderSubject] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTest, setActiveTest] = useState<StudyTest | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [reviewTest, setReviewTest] = useState<StudyTest | null>(null);
  const [geminiModel, setGeminiModel] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ☁️ Ask the server which engine powers Study (status only, no key).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/study")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setGeminiModel(d?.configured ? d.model || "Gemini" : null);
      })
      .catch(() => {
        if (!cancelled) setGeminiModel(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const folders = useLiveQuery(
    () => db.studyFolders.orderBy("updatedAt").reverse().toArray(),
    [],
    [],
  );

  const selectedFolder = folders?.find((f) => f.id === selectedFolderId) || null;

  const files = useLiveQuery(
    async () =>
      selectedFolderId
        ? await db.studyFiles.where("folderId").equals(selectedFolderId).toArray()
        : [],
    [selectedFolderId],
    [],
  );

  const tests = useLiveQuery(
    async () => {
      if (!selectedFolderId) return [];
      const all = await db.studyTests.where("folderId").equals(selectedFolderId).toArray();
      return all.sort((a, b) => b.createdAt - a.createdAt);
    },
    [selectedFolderId],
    [],
  );

  const material = useMemo(
    () =>
      (files || [])
        .map((f) => `# ${f.name}\n${f.text}`)
        .join("\n\n")
        .trim(),
    [files],
  );

  if (!open) return null;

  // ---------------- Folders ----------------
  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) {
      notify("Enter a folder name.", "warn");
      return;
    }
    try {
      const id = `folder_${crypto.randomUUID()}`;
      await db.studyFolders.add({
        id,
        name: newFolderName.trim(),
        subject: newFolderSubject.trim() || newFolderName.trim(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      setNewFolderName("");
      setNewFolderSubject("");
      setIsCreating(false);
      setSelectedFolderId(id);
      notify("Study folder created.", "success");
    } catch (err: any) {
      addLog("error", "Failed to create folder", err?.stack || String(err));
      notify("Failed to create folder.", "error");
    }
  };

  const handleDeleteFolder = async (id: string) => {
    const ok = await confirmDialog(
      "Delete this folder and all its documents and tests?",
      { confirmLabel: "Delete", danger: true },
    );
    if (!ok) return;
    try {
      await db.studyFiles.where("folderId").equals(id).delete();
      await db.studyTests.where("folderId").equals(id).delete();
      await db.studyFolders.delete(id);
      if (selectedFolderId === id) setSelectedFolderId(null);
      notify("Folder deleted.", "success");
    } catch (err: any) {
      addLog("error", "Failed to delete folder", err?.stack || String(err));
      notify("Failed to delete folder.", "error");
    }
  };

  // ---------------- Files ----------------
  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || !selectedFolderId) return;
    setIsUploading(true);
    try {
      let added = 0;
      let skipped = 0;
      for (const file of Array.from(list)) {
        let text = "";
        try {
          text = await extractTextFromFile(file, { ocrImage: extractImageText });
        } catch (err: any) {
          addLog("warn", `Failed to parse ${file.name}`, err?.stack || String(err));
        }
        if (!text.trim()) {
          skipped += 1;
          continue;
        }
        await db.studyFiles.add({
          id: `file_${crypto.randomUUID()}`,
          folderId: selectedFolderId,
          name: file.name,
          type: file.type || "text/plain",
          size: file.size,
          text,
          createdAt: Date.now(),
        });
        added += 1;
      }
      await db.studyFolders.update(selectedFolderId, { updatedAt: Date.now() });
      if (added) notify(`${added} file${added === 1 ? "" : "s"} added.`, "success");
      if (skipped)
        notify(`${skipped} file${skipped === 1 ? "" : "s"} skipped (unsupported or empty).`, "warn");
    } catch (err: any) {
      addLog("error", "Failed to upload files", err?.stack || String(err));
      notify("Failed to upload files.", "error");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteFile = async (id: string) => {
    try {
      await db.studyFiles.delete(id);
    } catch (err: any) {
      addLog("error", "Failed to delete file", err?.stack || String(err));
    }
  };

  // ---------------- Tests ----------------
  const handleGenerateTest = async () => {
    if (!selectedFolderId) {
      notify("Select a folder first.", "warn");
      return;
    }
    if (!material) {
      notify("Upload some documents to this folder first.", "warn");
      return;
    }
    setIsGenerating(true);
    try {
      const prompt = `You are a study assistant. Based ONLY on the material below, create 5 multiple-choice questions that test understanding.
Return ONLY a valid JSON array (no markdown, no prose). Each item must be:
{"question": string, "options": [4 strings], "answerIndex": number (0-3), "explanation": string}

MATERIAL:
${material.slice(0, 8000)}`;

      const raw = await generate(prompt);
      const parsed = extractJson(raw);
      const questions: StudyQuestion[] = (Array.isArray(parsed) ? parsed : [])
        .filter((q: any) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
        .slice(0, 10)
        .map((q: any) => ({
          id: `q_${crypto.randomUUID()}`,
          question: String(q.question),
          options: q.options.map((o: any) => String(o)),
          answerIndex: Math.min(
            Math.max(0, Number(q.answerIndex) || 0),
            q.options.length - 1,
          ),
          explanation: q.explanation ? String(q.explanation) : undefined,
        }));

      if (!questions.length) throw new Error("The model did not return valid questions");

      const test: StudyTest = {
        id: `test_${crypto.randomUUID()}`,
        folderId: selectedFolderId,
        title: `Test · ${new Date().toLocaleString()}`,
        questions,
        total: questions.length,
        createdAt: Date.now(),
      };
      await db.studyTests.add(test);
      setActiveTest(test);
      setAnswers(new Array(questions.length).fill(-1));
      setReviewTest(null);
      notify("Test generated. Good luck!", "success");
    } catch (err: any) {
      addLog("error", "Failed to generate test", err?.stack || String(err));
      notify(`Failed to generate test: ${err?.message || err}`, "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmitTest = async () => {
    if (!activeTest) return;
    if (answers.some((a) => a < 0)) {
      notify("Answer every question before submitting.", "warn");
      return;
    }
    const score = activeTest.questions.reduce(
      (acc, q, i) => acc + (answers[i] === q.answerIndex ? 1 : 0),
      0,
    );
    try {
      await db.studyTests.update(activeTest.id, {
        answers,
        score,
        completedAt: Date.now(),
      });
      const updated: StudyTest = {
        ...activeTest,
        answers,
        score,
        completedAt: Date.now(),
      };
      setReviewTest(updated);
      setActiveTest(null);
      notify(`You scored ${score}/${activeTest.total}.`, "success");
    } catch (err: any) {
      addLog("error", "Failed to save test result", err?.stack || String(err));
      notify("Failed to save test result.", "error");
    }
  };

  const handleDeleteTest = async (id: string) => {
    const ok = await confirmDialog("Delete this test and its result?", {
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await db.studyTests.delete(id);
  };

  const startTest = (test: StudyTest) => {
    setReviewTest(null);
    setActiveTest(test);
    setAnswers(test.answers?.length ? [...test.answers] : new Array(test.questions.length).fill(-1));
  };

  // ---------------- Render ----------------
  const renderLibrary = () => (
    <div className="flex-1 flex min-h-0">
      {/* Folders */}
      <div className="w-64 shrink-0 border-r border-white/5 flex flex-col min-h-0">
        <div className="p-3 border-b border-white/5">
          <button
            onClick={() => setIsCreating((v) => !v)}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl text-sm font-semibold transition-colors"
          >
            <Plus size={16} /> New Folder
          </button>
          {isCreating && (
            <form onSubmit={handleCreateFolder} className="mt-3 space-y-2">
              <input
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50"
              />
              <input
                value={newFolderSubject}
                onChange={(e) => setNewFolderSubject(e.target.value)}
                placeholder="Subject / topic (optional)"
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-emerald-500/50"
              />
              <div className="flex gap-2">
                <button type="submit" className="flex-1 py-2 bg-emerald-500 text-gray-900 rounded-lg text-xs font-bold">
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="flex-1 py-2 bg-[#2a2a2a] text-gray-300 rounded-lg text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {(folders || []).length === 0 ? (
            <p className="text-xs text-gray-600 text-center py-6">No folders yet</p>
          ) : (
            (folders || []).map((folder) => (
              <div
                key={folder.id}
                onClick={() => setSelectedFolderId(folder.id)}
                className={`group flex items-center gap-2 p-2.5 rounded-lg cursor-pointer transition-colors ${
                  selectedFolderId === folder.id
                    ? "bg-[#2F2F2F] text-gray-100"
                    : "text-gray-400 hover:bg-[#212121] hover:text-gray-200"
                }`}
              >
                {selectedFolderId === folder.id ? <FolderOpen size={16} /> : <Folder size={16} />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">{folder.name}</p>
                  <p className="text-[10px] text-gray-500 truncate">{folder.subject}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteFolder(folder.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-opacity"
                  title="Delete folder"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Files */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {!selectedFolder ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-600">
            <BookOpen size={32} className="mb-3" />
            <p className="text-sm font-semibold uppercase tracking-wider">Select or create a folder</p>
            <p className="text-[11px] mt-1">Group your study material by subject or topic.</p>
          </div>
        ) : (
          <>
            <div className="p-3 border-b border-white/5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-200 truncate">{selectedFolder.name}</p>
                <p className="text-[11px] text-gray-500">
                  {(files || []).length} document{(files || []).length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleUpload}
                  className="hidden"
                  accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.xml,.html,.htm,.yaml,.yml,.ini,.srt,.py,.js,.ts,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp,.epub,.rtf,.zip,image/*,text/*"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="flex items-center gap-2 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                  Upload files
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {(files || []).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-gray-600">
                  <FileText size={28} className="mb-2" />
                  <p className="text-xs">No documents yet. Upload PDFs, Word, slides, sheets, images and more.</p>
                </div>
              ) : (
                (files || []).map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center gap-3 p-3 bg-[#1f1f1f] border border-white/5 rounded-xl"
                  >
                    <FileText size={16} className="text-emerald-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-200 truncate">{file.name}</p>
                      <p className="text-[10px] text-gray-500">
                        {(file.size / 1024).toFixed(1)} KB · {file.text.length.toLocaleString()} chars
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteFile(file.id)}
                      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                      title="Delete document"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const renderTestRunner = (test: StudyTest, isReview: boolean) => (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-200">{test.title}</h3>
          <button
            onClick={() => {
              setActiveTest(null);
              setReviewTest(null);
            }}
            className="text-xs text-gray-400 hover:text-white px-3 py-1.5 bg-[#2a2a2a] rounded-lg"
          >
            Close
          </button>
        </div>

        {isReview && test.score !== undefined && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <p className="text-sm font-bold text-emerald-400">
              Score: {test.score}/{test.total}
            </p>
          </div>
        )}

        {test.questions.map((q, qi) => {
          const chosen = isReview ? test.answers?.[qi] : answers[qi];
          return (
            <div key={q.id} className="p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
              <p className="text-sm font-medium text-gray-200 mb-3">
                {qi + 1}. {q.question}
              </p>
              <div className="space-y-2">
                {q.options.map((opt, oi) => {
                  const isChosen = chosen === oi;
                  const isCorrect = q.answerIndex === oi;
                  let cls =
                    "border-white/10 bg-[#0a0a0a] hover:border-white/20 text-gray-300";
                  if (isReview) {
                    if (isCorrect) cls = "border-emerald-500/50 bg-emerald-500/10 text-emerald-300";
                    else if (isChosen) cls = "border-red-500/50 bg-red-500/10 text-red-300";
                  } else if (isChosen) {
                    cls = "border-emerald-500/50 bg-emerald-500/10 text-emerald-300";
                  }
                  return (
                    <button
                      key={oi}
                      disabled={isReview}
                      onClick={() => {
                        const next = [...answers];
                        next[qi] = oi;
                        setAnswers(next);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {isReview && q.explanation && (
                <p className="mt-3 text-xs text-gray-400 leading-relaxed">{q.explanation}</p>
              )}
            </div>
          );
        })}

        {!isReview && (
          <button
            onClick={handleSubmitTest}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl font-bold transition-colors"
          >
            Submit Test
          </button>
        )}
      </div>
    </div>
  );

  const renderTests = () => {
    if (activeTest) return renderTestRunner(activeTest, false);
    if (reviewTest) return renderTestRunner(reviewTest, true);
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {!selectedFolder ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-gray-600">
              <GraduationCap size={32} className="mb-3" />
              <p className="text-sm font-semibold uppercase tracking-wider">Select a folder</p>
              <p className="text-[11px] mt-1">Tests are generated from a folder&apos;s documents.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 p-4 bg-[#1f1f1f] border border-white/5 rounded-xl">
                <div>
                  <p className="text-sm font-medium text-white">Generate a test</p>
                  <p className="text-xs text-gray-500">
                    {material
                      ? `${(files || []).length} document(s) · ${material.length.toLocaleString()} chars of material`
                      : "Upload documents first"}
                  </p>
                </div>
                <button
                  onClick={handleGenerateTest}
                  disabled={isGenerating || !material}
                  className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-900 rounded-xl text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                  {isGenerating ? "Generating…" : "Generate"}
                </button>
              </div>

              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                  <History size={13} /> Previous tests
                </p>
                {(tests || []).length === 0 ? (
                  <p className="text-xs text-gray-600 py-6 text-center">No tests yet.</p>
                ) : (
                  <div className="space-y-2">
                    {(tests || []).map((test) => (
                      <div
                        key={test.id}
                        className="flex items-center gap-3 p-3.5 bg-[#1f1f1f] border border-white/5 rounded-xl"
                      >
                        <ClipboardCheck size={16} className="text-emerald-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-200 truncate">{test.title}</p>
                          <p className="text-[10px] text-gray-500">
                            {test.questions.length} questions
                            {test.score !== undefined
                              ? ` · Score ${test.score}/${test.total}`
                              : " · Not completed"}
                          </p>
                        </div>
                        <button
                          onClick={() => startTest(test)}
                          className="shrink-0 px-3 py-1.5 text-xs font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-lg transition-colors flex items-center gap-1"
                        >
                          {test.score !== undefined ? "Review" : "Start"} <ChevronRight size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteTest(test.id)}
                          className="shrink-0 p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                          title="Delete test"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[125] bg-[#171717] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 bg-[#1A1A1A] shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
            <GraduationCap size={18} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Study</h2>
            <p className="text-[11px] text-gray-500">
              {geminiModel
                ? `Powered by ${geminiModel} · key stays on the server`
                : "Learn from your documents and test yourself"}
            </p>
          </div>
          {geminiModel && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky-500/10 border border-sky-500/20 text-sky-400 rounded-lg text-[10px] font-bold uppercase tracking-tight">
              ☁️ Gemini
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-[#212121] rounded-lg p-1">
            <button
              onClick={() => setActiveTab("library")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === "library" ? "bg-[#2F2F2F] text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              Library
            </button>
            <button
              onClick={() => setActiveTab("tests")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === "tests" ? "bg-[#2F2F2F] text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              Tests
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white hover:bg-[#2F2F2F] rounded-full transition-colors"
            aria-label="Close study"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        {activeTab === "library" ? renderLibrary() : renderTests()}
      </div>
    </div>
  );
}
