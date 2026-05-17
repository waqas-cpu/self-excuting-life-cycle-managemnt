/**
 * Layer 2 runtime configuration (Gate L2-PROC / L2-CORE).
 *
 * Free LLM path: Groq OpenAI-compatible API (no card on signup; rate limits apply).
 * Console: https://console.groq.com � env `GROQ_API_KEY`.
 *
 * Alternative free tier: Google Gemini `gemini-2.0-flash` via `GEMINI_API_KEY`
 * (Generative Language API). Switch `llm.provider` to `"gemini"` after governance review.
 */
export const L2_CONFIG = {
  llm: {
    /** Pinned for reproducibility; change only via governance PR. */
    provider: "groq" as "groq" | "gemini",
    /** Groq: OpenAI-compatible chat completions */
    groq: {
      baseUrl: "https://api.groq.com/openai/v1",
      /** Free-tier friendly; strong JSON adherence at temperature 0 */
      model: "llama-3.3-70b-versatile",
      maxTokens: 512,
      temperature: 0,
      topP: 0,
    },
    /** Google Generative Language API (free quota) */
    gemini: {
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-2.0-flash",
      maxOutputTokens: 512,
      temperature: 0,
      topP: 0,
    },
  },
  zk: {
    /** Gate 2.1.1 � exact pin */
    snarkjsVersion: "0.7.5" as const,
    proofTimeoutMs: 180_000,
  },
} as const;

export type L2Config = typeof L2_CONFIG;
