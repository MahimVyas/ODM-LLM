import { create } from "zustand";

export type FeedbackLevel = "info" | "success" | "warn" | "error";

export interface LogEntry {
  id: string;
  level: FeedbackLevel;
  message: string;
  detail?: string;
  timestamp: number;
}

export interface NoticeItem {
  id: string;
  message: string;
  level: FeedbackLevel;
  duration: number;
}

interface ConfirmOptions {
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmRequest {
  id: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  resolve: (value: boolean) => void;
}

interface FeedbackState {
  logs: LogEntry[];
  notices: NoticeItem[];
  logsOpen: boolean;
  confirmRequest: ConfirmRequest | null;
  addLog: (level: FeedbackLevel, message: string, detail?: string) => void;
  notify: (message: string, level?: FeedbackLevel, duration?: number) => void;
  dismissNotice: (id: string) => void;
  openLogs: () => void;
  closeLogs: () => void;
  clearLogs: () => void;
  confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (value: boolean) => void;
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  logs: [],
  notices: [],
  logsOpen: false,
  confirmRequest: null,
  addLog: (level, message, detail) =>
    set((state) => ({
      logs: [
        { id: uid(), level, message, detail, timestamp: Date.now() },
        ...state.logs,
      ].slice(0, 500),
    })),
  notify: (message, level = "info", duration = 5000) => {
    get().addLog(level, message);
    set((state) => ({
      notices: [...state.notices, { id: uid(), message, level, duration }].slice(-3),
    }));
  },
  dismissNotice: (id) =>
    set((state) => ({ notices: state.notices.filter((n) => n.id !== id) })),
  openLogs: () => set({ logsOpen: true }),
  closeLogs: () => set({ logsOpen: false }),
  clearLogs: () => set({ logs: [] }),
  confirm: (message, options) =>
    new Promise<boolean>((resolve) => {
      set({
        confirmRequest: {
          id: uid(),
          message,
          confirmLabel: options?.confirmLabel ?? "Confirm",
          cancelLabel: options?.cancelLabel ?? "Cancel",
          danger: options?.danger ?? true,
          resolve,
        },
      });
    }),
  resolveConfirm: (value) => {
    const request = get().confirmRequest;
    if (request) request.resolve(value);
    set({ confirmRequest: null });
  },
}));

// Convenience helpers usable outside React components
export const notify = (
  message: string,
  level?: FeedbackLevel,
  duration?: number,
) => useFeedbackStore.getState().notify(message, level, duration);

export const addLog = (
  level: FeedbackLevel,
  message: string,
  detail?: string,
) => useFeedbackStore.getState().addLog(level, message, detail);

export const confirmDialog = (message: string, options?: ConfirmOptions) =>
  useFeedbackStore.getState().confirm(message, options);
