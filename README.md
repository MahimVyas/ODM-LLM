# ODM — On-Device Multimodal Engine

ODM is a privacy-conscious AI chat application built with Next.js. It supports local, browser-based inference with WebLLM and optional cloud inference through a user-configured AI provider. Conversations, model downloads, and API configuration are managed from a focused desktop interface.

## Highlights

- **Local AI in the browser** — Runs supported language models with WebGPU through `@mlc-ai/web-llm`.
- **Optional cloud providers** — Connect OpenAI-compatible, Anthropic, Google, Groq, or custom endpoints and receive streamed responses.
- **Sliding local context** — Retains the complete chat locally while sending the newest relevant turns to local models, preventing context-window errors from interrupting a long conversation.
- **Model Insight panel** — Inspect the selected model, context budget, estimated token usage, generation state, features, and inference mode without leaving the chat.
- **Image understanding** — Uses a local vision worker to classify uploaded images and add that context to a prompt.
- **Persistent local data** — Chat history and cloud-provider configurations are stored in IndexedDB on the device.
- **Model and storage controls** — Select local models, monitor download progress, and clear downloaded model caches when needed.
- **Shareable conversations** — Copy a conversation, create a local share link, or share text through WhatsApp.

## How inference works

### Local mode

Local models run in the browser using WebGPU and WebAssembly. Prompts and generated responses stay on the device. The bundled WebLLM configurations use a 4,096-token context window; ODM reserves room for the response and sends a sliding window of recent messages when a chat becomes long.

### Cloud mode

When Cloud API mode is selected, ODM sends the conversation to the configured provider through the application’s streaming chat endpoint. API keys are stored locally in the browser’s IndexedDB. Review the privacy policy and data-handling terms of the selected provider before using cloud mode.

## Supported local models

The model picker currently includes:

| Model | Intended use | Approximate download |
| --- | --- | --- |
| SmolLM2 360M | Fast, lightweight chat | 200 MB |
| Llama 3.2 1B | Everyday chat | 800 MB |
| SmolLM2 1.7B | General tasks and coding | 1 GB |
| Phi-3.5 Mini | Reasoning and mathematical tasks | 2 GB |

Actual speed and availability depend on browser WebGPU support, available memory, and storage capacity.

## Requirements

- Node.js 20 or later
- A modern desktop browser with WebGPU support (Chrome, Edge, or Safari where available)
- Google OAuth credentials for sign-in
- A provider API key only when using Cloud API mode

## Setup

Install dependencies:

```bash
npm install
```

Create `.env.local`:

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
NEXTAUTH_SECRET=your_nextauth_secret
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Using Cloud API mode

1. Sign in and open **Settings**.
2. Add an API configuration with its provider, model name, and API key.
3. Mark the configuration active.
4. Select Cloud API mode and choose the configuration.
5. Send a message; generated tokens stream into the active chat.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create a production build |
| `npm run start` | Run the production server |
| `npx tsc --noEmit` | Type-check the project |

## Technology

- Next.js 16 and React 19
- Tailwind CSS 4
- WebLLM / MLC for local language-model inference
- Transformers.js for local image classification
- Dexie and IndexedDB for local persistence
- NextAuth with Google OAuth

## Notes

ODM is designed for desktop use. Local model responses can be inaccurate, and local inference requires significant GPU memory and browser storage. This repository does not currently include a license file; add one before redistributing the project.
