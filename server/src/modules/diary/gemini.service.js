import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { normalizeGeminiEstimate } from "./diary.rules.js";

const GEMINI_PROMPT = `Analyze this food photo and return a rough nutritional estimate as JSON with exact keys:
{
  "name": "short descriptive name of the meal",
  "portions": 1,
  "portionUnit": "serving",
  "calories": 450,
  "proteinGrams": 25,
  "carbsGrams": 45,
  "fatGrams": 16,
  "notes": "brief 1-sentence note on portion assumptions"
}
Rules:
- Use realistic kcal and gram estimates for the visible food on the plate/bowl.
- If the image does not clearly show food or drink, return {"notFood": true}.`;

const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"];

async function callGeminiModel({ model, apiKey, buffer, mimeType, fetchImpl }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    return await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: GEMINI_PROMPT },
              {
                inlineData: {
                  mimeType,
                  data: buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function estimateMealWithGemini({ buffer, mimeType, fetchImpl = globalThis.fetch }) {
  const apiKey = (env.geminiApiKey || "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) {
    throw new ApiError(
      503,
      "AI meal photo estimation is unavailable right now. You can log your meal manually instead.",
    );
  }

  const modelsToTry = [...new Set([env.geminiModel, ...FALLBACK_MODELS].filter(Boolean))];
  let response = null;
  let lastUpstreamMessage = "";

  for (const model of modelsToTry) {
    try {
      response = await callGeminiModel({ model, apiKey, buffer, mimeType, fetchImpl });
    } catch {
      throw new ApiError(
        502,
        "Could not reach the nutrition estimator right now. You can still log your meal manually.",
      );
    }

    if (response.ok) break;

    const errPayload = await response.json?.().catch(() => null);
    lastUpstreamMessage = errPayload?.error?.message || "";
    console.error(`[Gemini] model=${model} status=${response.status} message=${lastUpstreamMessage}`);

    // Retry with the next free model only if this model isn't found or is rate-limited.
    if (response.status !== 404 && response.status !== 429) {
      break;
    }
  }

  if (!response || !response.ok) {
    if (response?.status === 400 && /api key/i.test(lastUpstreamMessage)) {
      throw new ApiError(
        502,
        "Invalid Gemini API key in server/.env. Check your key in Google AI Studio or log your meal manually.",
      );
    }
    throw new ApiError(
      502,
      "The nutrition estimator could not analyze this photo right now. You can still log your meal manually.",
    );
  }

  const payload = await response.json().catch(() => null);
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new ApiError(
      502,
      "The nutrition estimator returned an empty response. You can still log your meal manually.",
    );
  }

  let parsed;
  try {
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ApiError(
      502,
      "Could not read the nutrition estimate. You can still log your meal manually.",
    );
  }

  if (parsed?.notFood) {
    throw new ApiError(
      400,
      "No food was detected in this photo. Please upload a clear photo of a meal, or log your meal manually.",
    );
  }

  return normalizeGeminiEstimate(parsed);
}