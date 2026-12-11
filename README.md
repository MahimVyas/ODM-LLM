# ODM

**On-Device Multimodal Engine** — a privacy-first AI chat app that runs language models directly in your browser with WebGPU, and optionally connects to cloud providers when you need more power.

<p>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="WebLLM" src="https://img.shields.io/badge/WebLLM-WebGPU-10B981" />
  <img alt="License" src="https://img.shields.io/badge/license-not_set-lightgrey" />
</p>

ODM is a desktop-focused AI workspace built with Next.js. It runs supported language models locally through `@mlc-ai/web-llm` and WebGPU, or streams responses from a cloud provider you configure. Chats, model downloads and API keys never leave your device unless you explicitly use cloud mode.

---

## Table of contents

- [Screenshots](#screenshots)
- [Features](#features)
- [How inference works](#how-inference-works)
- [Supported local models](#supported-local-models)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Usage](#usage)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Privacy and security](#privacy-and-security)
- [Troubleshooting](#troubleshooting)

---

## Screenshots

### Chat interface

The main workspace: a focused conversation view with the model status, share actions and a collapsible sidebar.

![ODM chat interface](docs/screenshots/chat.png)

### Settings

A categorized settings experience covering general status, appearance, models and storage, AI providers, and data privacy.

![ODM settings](docs/screenshots/settings.png)

### Cloud API providers

Connect OpenAI-compatible, Anthropic, Google, Groq or custom endpoints. Keys are stored locally in IndexedDB.

![Cloud API providers](docs/screenshots/api-providers.png)

### Model selection

Pick from the available on-device models, see which are already cached, and delete individual models to reclaim space.

![Model selection](docs/screenshots/models.png)

### Model Insight

Inspect the active model's architecture, context budget, token usage, capabilities and generation details without leaving the chat.

![Model Insight](docs/screenshots/model-insight.png)

---

## Features

- **Local AI in the browser** — runs supported models with WebGPU through `@mlc-ai/web-llm`; prompts and responses stay on the device.
- **Optional cloud inference** — stream responses from OpenAI-compatible, Anthropic, Google, Groq or custom providers.
- **Sliding local context** — keeps the full conversation locally while sending the newest relevant turns to the model, so long chats don't hit the context window.
- **Model Insight panel** — per-model architecture, quantization, context, license, speed, memory, capabilities and live token estimates.
- **Model and storage management** — download, switch and delete individual models, a one-click **Performance mode** that keeps a single model, and a **persistent storage** request to protect downloads from eviction.
- **Continue where you left off** — resumes the last used model (or any available one) when you open a chat without a loaded engine.
- **Image understanding** — a local vision worker classifies uploaded images and adds that context to your prompt.
- **Appearance options** — accent color, reduced motion and compact chat, persisted locally.
- **Shareable conversations** — copy a conversation, create a local share link, or share text through WhatsApp.
- **On-screen feedback and logs** — toasts, confirm dialogs and a full-screen log viewer instead of browser alerts.

---

## How inference works

### Local mode

Local models run in the browser using WebGPU and WebAssembly. Prompts and generated responses stay on your device. The bundled WebLLM configurations use a 4,096-token context window; ODM reserves room for the response and sends a sliding window of recent messages when a chat grows long.

Model weights are cached in **IndexedDB** (a more generous backend than the Cache API), and ODM can request **persistent storage** so the browser does not evict them.

### Cloud mode

When Cloud API mode is enabled, ODM sends the conversation to the configured provider through the app's streaming chat endpoint. API keys are stored locally in the browser's IndexedDB and sent directly to the provider. Review the selected provider's privacy policy and data-handling terms before using cloud mode.

---

## Supported local models

| Model | Parameters | Approximate size | Best for |
| --- | --- | --- | --- |
| SmolLM2 360M | 360M | ~200 MB | Quick answers and low-power devices |
| Llama 3.2 1B | 1.2B | ~800 MB | Everyday chat and drafting |
| SmolLM2 1.7B | 1.7B | ~1.0 GB | Coding help and general reasoning |
| Phi-3.5 Mini | 3.8B | ~2.0 GB | Math, logic and complex prompts |

All bundled configurations use a 4,096-token context window. Actual speed and availability depend on your browser's WebGPU support, available memory and storage.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19 |
| Styling | Tailwind CSS 4 |
| Local inference | `@mlc-ai/web-llm` (MLC / WebGPU) |
| Vision | Transformers.js |
| Local data | Dexie + IndexedDB |
| Auth | NextAuth (Google OAuth) |
| Language | TypeScript |

---

## Getting started

### Requirements

- Node.js 20 or later
- A modern desktop browser with WebGPU support (Chrome, Edge or Safari where available)
- Google OAuth credentials for sign-in
- A provider API key only if you want cloud mode

### Installation

```bash
git clone https://github.com/MahimVyas/ODM-LLM.git
cd ODM-LLM
npm install
```

### Environment variables

Copy the example file and fill in your secrets:

```bash
cp .env.example .env.local
```

```env
# 🔐 Server-side only — .env.local is gitignored and never committed.
# These are read by route handlers on the server and are NOT bundled into
# the browser JavaScript (no NEXT_PUBLIC_ prefix).

# Google Gemini key: powers the Study tab and the built-in Gemini cloud
# provider. Get one at https://aistudio.google.com/apikey
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash

# Optional: sign-in
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
NEXTAUTH_SECRET=your_nextauth_secret
```

> **Security:** keep `GEMINI_API_KEY` out of the client. The Study tab calls
> `POST /api/study`, and cloud chat with the built-in Gemini config calls
> `POST /api/chat` — both inject the key on the server. Never prefix a secret
> with `NEXT_PUBLIC_`, and never paste a key into Settings → AI Providers that
> you would not want stored in your browser's IndexedDB.

#### Deploying to Vercel

`.env.local` is gitignored, so **Vercel does not receive it automatically** —
without the key, `/api/study` returns 503 and the Study tab shows a
"⚠️ No server key" warning. To enable cloud Study:

1. Vercel → your project → **Settings → Environment Variables**
2. Add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-3.8-flash`),
   plus `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `NEXTAUTH_SECRET` if you
   use sign-in
3. **Redeploy**

Variables must be server-side only — never add a `NEXT_PUBLIC_` prefix.

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production build

```bash
npm run build
npm run start
```

---

## Usage

### Local chat

1. Sign in.
2. Open **Select AI Engine** from the sidebar and choose a model.
3. Wait for the model to download and initialize.
4. Send a prompt, or upload an image for local vision analysis.

### Cloud API mode

1. Sign in and open **Settings → AI Providers**.
2. Add a configuration with its provider, model name and API key.
3. Mark it as active.
4. Toggle **Cloud API** in the sidebar and select the configuration.
5. Send a message; tokens stream into the active chat.

### Managing storage

- **Settings → Models & Storage** lists downloaded models with per-model delete and **Delete All**.
- **Performance mode** keeps a single model and removes the rest.
- **Persistent storage** asks the browser to protect your downloads from automatic eviction.

---

## Project structure

```
ODM-LLM/
├─ app/
│  ├─ chat/page.tsx        # Main chat workspace
│  ├─ api/                 # Auth, chat proxy and API-config routes
│  ├─ worker.ts            # WebLLM inference worker
│  ├─ vision-worker.ts     # Image classification worker
│  └─ globals.css          # Tailwind + appearance CSS
├─ components/
│  ├─ Sidebar.tsx          # Collapsible navigation
│  ├─ SettingsModal.tsx    # Categorized settings
│  ├─ FeedbackOverlay.tsx  # Toasts, confirms and logs
│  ├─ ModelInsight…        # Model Insight panel (in chat page)
│  └─ OnboardingGuide.tsx
├─ lib/
│  ├─ models.ts            # Model list + WebLLM app config
│  ├─ feedback.ts          # Global feedback store
│  ├─ preferences.ts       # Persisted appearance settings
│  ├─ db.ts                # Dexie database
│  └─ store.ts             # UI store
├─ docs/screenshots/       # README images
└─ public/
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Run the production server |
| `npm run lint` | Lint the project |
| `npx tsc --noEmit` | Type-check without emitting |

---

## Privacy and security

- Chat history, API keys and downloaded models are stored locally in IndexedDB.
- Local inference runs entirely on your device; nothing is sent anywhere.
- Cloud mode sends prompts only to the provider you configure.
- **Server-held secrets never reach the browser.** `GEMINI_API_KEY` lives in
  `.env.local` (gitignored) and is only read by route handlers
  (`/api/study`, `/api/chat`), which send it to Google in the `x-goog-api-key`
  header — never in a URL, so it cannot leak into request logs or history.
  The built-in Gemini config stores **no** key in the browser; Settings only
  shows a Ready/Not-set status fetched from the server.
- Never commit `.env.local`. Only `.env.example` (placeholders) is tracked.
- Running untrusted code or prompts is always a risk — only use models and providers you trust.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| WebGPU not available | Use a recent Chrome/Edge/Safari build with WebGPU enabled |
| Model download fails | Check your connection, free storage, or switch to cloud mode |
| Low storage warning | Delete unused models in **Settings → Models & Storage**, then retry |
| Slow responses | Try a smaller model or enable **Performance mode** |

---

<p align="center">Built with Next.js, WebLLM and WebGPU.</p>
