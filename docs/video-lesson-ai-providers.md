# Video lesson AI providers

Video lesson generation uses a server-side fallback chain in this order:

1. Google Gemini (`GEMINI_API_KEY`, using the existing `GEMINI_STUDY_MODEL` / `GEMINI_MODEL` selection).
2. OpenRouter (`OPENROUTER_API_KEY`, with `VIDEO_LESSON_OPENROUTER_MODEL`; defaults to `google/gemini-3.8-flash`).
3. DeepSeek's direct API (`DEEPSEEK_API_KEY`, with `DEEPSEEK_MODEL`; defaults to `deepseek-flash`).

Set these variables in the server's `.env.local` for development or in the server deployment's environment settings. Keep all keys server-side; do not prefix them with `NEXT_PUBLIC_`. Existing `OPENROUTER_MODEL`, `OPENROUTER_STUDY_MODEL`, Gemini, and other feature-specific model settings remain unchanged.

DeepSeek direct API keys are created at [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys). StudyStation calls the official `https://api.deepseek.com/chat/completions` endpoint and requests JSON mode. The model name is configurable because provider catalogs change.

If a request reports insufficient balance, the API key can still be configured correctly: DeepSeek returns HTTP 402 when the API account has no available balance. Check the API platform's balance/top-up page; this is separate from whether the key is present in `.env.local`.

All providers receive the same lesson prompt and scene structure. Gemini receives a JSON response schema; OpenRouter and DeepSeek receive JSON mode where supported. Every response is parsed, checked for required lesson and visual fields, normalized by `normalizeVideoStoryboard`, and only then returned to the Remotion worker. Invalid or truncated JSON gets at most one repair request on that provider before fallback proceeds. Authentication, model availability, credits, rate limits, and temporary failures are classified without logging provider response bodies or returning raw provider errors.

The automated mocked flow tests run with:

```sh
npm run test:video-lesson
```
