# ODM (On-Device Multimodal Engine)

[![Release](https://img.shields.io/badge/Release-v1.1.0-emerald.svg)](https://github.com/yourusername/odm-llm/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

ODM is a zero-latency, privacy-first Edge AI application that runs advanced Large Language Models and Vision Transformers entirely within the browser. By leveraging WebAssembly and native WebGPU/CPU limits, ODM eliminates cloud server dependency, ensuring user data never leaves the device.

## What's in v1.1.0

* **Cloud API Configuration:** Connect to external AI providers (OpenAI, Anthropic, Google, Groq, or any OpenAI-compatible endpoint) via a new API Configuration panel in Settings. Store provider, API key, and model details locally in IndexedDB and switch seamlessly between local (WebLLM) and cloud inference.
* **Smart Model Management:** Dynamically select, download, and swap between highly optimized small WebGPU models (SmolLM2 360M, Llama 3.2 1B, SmolLM2 1.7B, Phi-3.5 Mini) directly from the UI.
* **Storage Control:** View cached models and instantly clear local browser cache or chat history from the Settings menu to free up hard drive space.
* **Mobile Guard:** Apple and Google currently restrict WebGPU RAM on mobile devices. ODM v1.0.0 introduces a seamless "Desktop Required" lock screen to prevent silent out-of-memory (OOM) crashes on phones.
* **Chat Export & Share:** Instantly share full conversation threads via WhatsApp, copy them as formatted text, or generate encoded local links.
* **In-App Feedback:** A built-in, slide-out feedback drawer that formats and sends user suggestions directly to the developer via the native mail client.
* **Auto-Initialization:** ODM automatically scans the browser cache on startup and instantly boots the AI engine if a model is already downloaded.

## Key Features

* **Zero-Latency Edge Inference:** Runs state-of-the-art LLMs natively in the browser using `@mlc-ai/web-llm`.
* **Cloud AI Integration:** Route chats through external API providers when local inference isn't desired. Streaming responses supported.
* **Local Multimodal Vision:** Processes image classification offline via a dedicated Web Worker running compressed vision models for instant local context.
* **Absolute Privacy:** Inference is computed entirely on your local hardware. Prompts and images are never transmitted to external APIs (cloud API keys are stored locally in IndexedDB only).
* **Persistent Local Storage:** Chat history is saved directly to the device using `Dexie.js` (IndexedDB wrapper), preventing RAM bloat while allowing infinite, scrollable history.
* **Enterprise-Grade Authentication:** Protected routes powered by `NextAuth.js` with server-side session validation and Google OAuth integration.
* **Premium Dark-Mode UI:** A seamless, sleek interface built with Tailwind CSS, featuring smooth slide-out drawers, responsive modals, and active hardware status indicators.

## Tech Stack

* **Framework:** Next.js 16 (App Router)
* **LLM Engine:** WebLLM (`@mlc-ai/web-llm`)
* **Vision Engine:** Transformers.js (`@huggingface/transformers`)
* **Database:** IndexedDB (via `Dexie.js`)
* **Authentication:** NextAuth.js (Google Provider)
* **Styling:** Tailwind CSS v4 + PostCSS
* **Icons:** Lucide React
* **State Management:** Zustand

## Getting Started

### Prerequisites
* Node.js (v20 or higher)
* A Google Cloud Console account (for OAuth credentials)
* A WebGPU-compatible desktop browser (Chrome, Edge, or Safari with WebGPU flags enabled)

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env.local` file with:

```
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
NEXTAUTH_SECRET=your_nextauth_secret
```

### Running

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

### Using Cloud API Mode

1. Sign in with Google
2. Go to Settings → AI API Configuration
3. Add a provider (OpenAI, Anthropic, Google, Groq, or Custom) with your API key and model
4. Set it as active
5. In the chat header, toggle to "☁️ Cloud API" and select your configured provider
6. Start chatting — responses stream directly from the provider
