import Dexie, { type EntityTable } from 'dexie';

interface ChatSession {
  id: string; // e.g., "chat_12345"
  title: string;
  updatedAt: number;
}

interface Message {
  id?: number;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  hasImage: boolean;
}

export interface ApiConfig {
  id: string;
  name: string; // Display name for the provider configuration
  provider: string; // e.g., "openai", "anthropic", "google", "groq", "custom"
  apiKey: string;
  model: string; // Model ID to use with this provider
  baseUrl?: string; // Custom base URL (for OpenAI-compatible proxies)
  isActive: boolean;
  createdAt: number;
}

/**
 * ☁️ Built-in Gemini provider: uses the server-held GEMINI_API_KEY, so the
 * key never reaches the browser. `apiKey` is intentionally empty.
 */
export const BUILTIN_GEMINI_ID = "api_builtin_gemini";

export function builtinGeminiConfig(model: string): ApiConfig {
  return {
    id: BUILTIN_GEMINI_ID,
    name: "Gemini (Built-in)",
    provider: "google",
    apiKey: "",
    model,
    isActive: false,
    createdAt: Date.now(),
  };
}

// 📚 Study mode
export interface StudyFolder {
  id: string;
  name: string;
  subject: string;
  createdAt: number;
  updatedAt: number;
}

export interface StudyFile {
  id: string;
  folderId: string;
  name: string;
  type: string;
  size: number;
  text: string; // extracted plain text used as study material
  createdAt: number;
}

export interface StudyQuestion {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
}

export interface StudyTest {
  id: string;
  folderId: string;
  title: string;
  questions: StudyQuestion[];
  answers?: number[];
  score?: number;
  total: number;
  createdAt: number;
  completedAt?: number;
}

/** One message inside a Study chat (folder or whole-library scope). */
export interface StudyChatMessage {
  role: 'user' | 'assistant';
  content: string;
  at: number;
}

/**
 * 📚 Study "Chat in the Folder" transcript.
 * `scope` is the primary key: a folder id for a single folder, or "library"
 * for a chat across every folder.
 */
export interface StudyChat {
  scope: string; // folder id | "library"
  messages: StudyChatMessage[];
  updatedAt: number;
}

const db = new Dexie('EdgeVisionDatabase') as Dexie & {
  chats: EntityTable<ChatSession, 'id'>;
  messages: EntityTable<Message, 'id'>;
  apiConfigs: EntityTable<ApiConfig, 'id'>;
  studyFolders: EntityTable<StudyFolder, 'id'>;
  studyFiles: EntityTable<StudyFile, 'id'>;
  studyTests: EntityTable<StudyTest, 'id'>;
  studyChats: EntityTable<StudyChat, 'scope'>;
};

db.version(1).stores({
  chats: 'id, updatedAt',
  messages: '++id, chatId',
  apiConfigs: 'id, isActive, createdAt',
});

db.version(2).stores({
  chats: 'id, updatedAt',
  messages: '++id, chatId',
  apiConfigs: 'id, isActive, createdAt',
  studyFolders: 'id, updatedAt',
  studyFiles: 'id, folderId, createdAt',
  studyTests: 'id, folderId, createdAt',
});

db.version(3).stores({
  chats: 'id, updatedAt',
  messages: '++id, chatId',
  apiConfigs: 'id, isActive, createdAt',
  studyFolders: 'id, updatedAt',
  studyFiles: 'id, folderId, createdAt',
  studyTests: 'id, folderId, createdAt',
  studyChats: 'scope, updatedAt',
});

export { db };
