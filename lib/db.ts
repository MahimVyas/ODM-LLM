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

const db = new Dexie('EdgeVisionDatabase') as Dexie & {
  chats: EntityTable<ChatSession, 'id'>;
  messages: EntityTable<Message, 'id'>;
  apiConfigs: EntityTable<ApiConfig, 'id'>;
};

db.version(1).stores({
  chats: 'id, updatedAt',
  messages: '++id, chatId',
  apiConfigs: 'id, isActive, createdAt',
});

export { db };
