# NEXUS Voice · TinyASR

NEXUS integrates the TinyASR project as a browser-side speech-to-text engine. Use the **Voice** button in AI Workspace to open the voice window and send its transcript into the chat composer, or open **NEXUS Voice** from the sidebar for standalone dictation and audio-file transcription.

## What it does

- Live microphone dictation with streaming text updates.
- Transcription of supported audio and video files through the browser's audio decoder.
- Automatic language identification and manual language/model selection.
- Copy transcript text, or send it to the open NEXUS AI Workspace.
- Word timestamps and audio playback controls in the TinyASR page.

TinyASR supplies quantized multilingual models for 75 languages and script variants. The engine and model packs are served by the official TinyASR project. See its current README and integration guide for supported language packs and upstream updates.

## Privacy and network behavior

Recognition runs locally in the user's browser through WebAssembly. The microphone stream and selected audio files are not uploaded to NEXUS, an AI provider, or the TinyASR model host. On first use, the browser downloads the engine's small WebAssembly files from the NEXUS site and downloads the selected speech model plus helper models from the official TinyASR Hugging Face repository. Speech model packs are approximately 30–38 MiB each; helper models add a few additional MiB. Subsequent use can benefit from browser caching.

No NEXUS server-side transcription endpoint is used. The transcript only enters the AI provider when the user chooses to submit it as an ordinary AI chat message.

## Browser requirements

- Use a modern browser with WebAssembly, Web Audio, AudioWorklet and microphone access support.
- Microphone access requires HTTPS and explicit browser permission.
- An internet connection is required for initial engine/model downloads. Once cached, recognition may continue offline, subject to browser cache and storage behavior.
- Recognition uses the single-threaded WebAssembly build so it does not require site-wide cross-origin isolation headers. This preserves the secure popup bridge to AI Workspace.
- Performance and accuracy vary by device, microphone, language, accent, background noise and selected model. Review the transcript before submitting important text.

## How to use

1. Open **AI Workspace** and choose **Voice**, or open **NEXUS Voice** from the sidebar.
2. Allow microphone access when prompted.
3. Keep **Auto-detect language** selected or choose a language/model manually.
4. Press **Record**, dictate, then press **Stop**.
5. Choose **Send to NEXUS AI** to place the transcript in the chat composer, or **Copy text** to copy it.
6. For an audio recording, choose **Transcribe a file…**. Review the resulting transcript before using it.

## Upstream and license

- Upstream project: https://github.com/dkaraush/tinyasr
- Integration guide: https://github.com/dkaraush/tinyasr/blob/main/INTEGRATION.md
- License: Apache License 2.0. The upstream license notice is included in the public TinyASR directory.
- NEXUS bundles the upstream browser demo structure and WebAssembly builds with a NEXUS theme and a same-origin chat-window message bridge. Model packs are fetched from the official upstream model repository at runtime.
