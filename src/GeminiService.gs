/**
 * GeminiService.gs
 * Single entry point for Gemini, with a provider toggle:
 *
 *   Script Property GEMINI_PROVIDER = 'apikey'  -> Gemini Developer API (AI Studio)
 *                                   = 'vertex'  -> Vertex AI (service account)
 *
 * Both providers expose the SAME signature:
 *   geminiGenerate(systemInstruction, userPrompt, opts) -> { text, raw }
 *   geminiGenerateJson(systemInstruction, userPrompt, schema, opts) -> parsed object
 *
 * Swapping providers requires NO code changes elsewhere — only the property value
 * plus the relevant credential property (GEMINI_API_KEY or the SA_* properties).
 */

/** Public: generate free-text. */
function geminiGenerate(systemInstruction, userPrompt, opts) {
  opts = opts || {};
  const provider = getProp('GEMINI_PROVIDER', 'apikey');
  const body = buildGeminiBody_(systemInstruction, userPrompt, opts, null);
  const json = provider === 'vertex'
    ? callVertex_(body)
    : callApiKey_(body);
  return { text: extractText_(json), raw: json };
}

/**
 * Public: generate structured JSON. Uses Gemini's responseSchema (controlled
 * generation) so the model is constrained to your schema — no brittle parsing.
 */
function geminiGenerateJson(systemInstruction, userPrompt, schema, opts) {
  opts = opts || {};
  const provider = getProp('GEMINI_PROVIDER', 'apikey');
  const body = buildGeminiBody_(systemInstruction, userPrompt, opts, schema);
  const json = provider === 'vertex'
    ? callVertex_(body)
    : callApiKey_(body);
  const text = extractText_(json);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error('Gemini did not return valid JSON: ' + text);
  }
}

/** Shared request body for both providers (the generateContent contract is identical). */
function buildGeminiBody_(systemInstruction, userPrompt, opts, schema) {
  const generationConfig = {
    temperature: opts.temperature === undefined ? 0.2 : opts.temperature,
    maxOutputTokens: opts.maxOutputTokens || CONFIG.GEMINI_MAX_OUTPUT_TOKENS
  };
  if (schema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = schema;
  }
  const body = {
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: generationConfig,
    // Conservative safety posture for enterprise content.
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
    ]
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }
  return body;
}

/** Provider A: Gemini Developer API with API key. */
function callApiKey_(body) {
  const key = getRequiredProp('GEMINI_API_KEY');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    CONFIG.GEMINI_MODEL + ':generateContent?key=' + encodeURIComponent(key);
  return fetchJsonWithRetry_(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
}

/** Provider B: Vertex AI with a service-account bearer token. */
function callVertex_(body) {
  const project = getRequiredProp('GCP_PROJECT_ID');
  const location = getProp('VERTEX_LOCATION', 'us-central1');
  const token = getServiceAccountToken_();
  const host = location === 'global'
    ? 'aiplatform.googleapis.com'
    : location + '-aiplatform.googleapis.com';
  const url = 'https://' + host + '/v1/projects/' + project +
    '/locations/' + location + '/publishers/google/models/' +
    CONFIG.GEMINI_MODEL + ':generateContent';
  return fetchJsonWithRetry_(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
}

/** Pull the first candidate's text out of a generateContent response. */
function extractText_(json) {
  if (json && json.candidates && json.candidates.length) {
    const parts = json.candidates[0].content && json.candidates[0].content.parts;
    if (parts && parts.length) {
      return parts.map(function (p) { return p.text || ''; }).join('');
    }
  }
  if (json && json.promptFeedback && json.promptFeedback.blockReason) {
    throw new Error('Gemini blocked the prompt: ' + json.promptFeedback.blockReason);
  }
  throw new Error('Unexpected Gemini response: ' + JSON.stringify(json).slice(0, 500));
}

/**
 * Mint a Google OAuth access token from a service-account key using a signed JWT.
 * The SA JSON key is stored (as a single Script Property) under SA_KEY_JSON.
 * Token is cached for ~55 min in CacheService to avoid re-signing on every call.
 */
function getServiceAccountToken_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('sa_access_token');
  if (cached) return cached;

  const sa = JSON.parse(getRequiredProp('SA_KEY_JSON'));
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };
  const toSign = base64url_(JSON.stringify(header)) + '.' + base64url_(JSON.stringify(claim));
  const signatureBytes = Utilities.computeRsaSha256Signature(toSign, sa.private_key);
  const jwt = toSign + '.' + base64url_(signatureBytes);

  const resp = fetchJsonWithRetry_('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    },
    muteHttpExceptions: true
  });
  if (!resp.access_token) {
    throw new Error('Service account token exchange failed: ' + JSON.stringify(resp));
  }
  // Cache slightly under the 1h expiry.
  cache.put('sa_access_token', resp.access_token, 3300);
  return resp.access_token;
}

/** URL-safe base64 for either a string or a byte[]. */
function base64url_(input) {
  const bytes = typeof input === 'string' ? Utilities.newBlob(input).getBytes() : input;
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

/** UrlFetch with exponential backoff on 429/5xx; returns parsed JSON. */
function fetchJsonWithRetry_(url, params) {
  let lastErr;
  for (let attempt = 0; attempt < CONFIG.FETCH_MAX_RETRIES; attempt++) {
    const resp = UrlFetchApp.fetch(url, params);
    const code = resp.getResponseCode();
    const text = resp.getContentText();
    if (code >= 200 && code < 300) {
      return text ? JSON.parse(text) : {};
    }
    if (code === 429 || code >= 500) {
      lastErr = new Error('HTTP ' + code + ': ' + text);
      Utilities.sleep(Math.pow(2, attempt) * 500 + Math.floor(attempt * 137)); // backoff
      continue;
    }
    // 4xx other than 429 — not retryable.
    throw new Error('HTTP ' + code + ': ' + text);
  }
  throw lastErr || new Error('Request failed after retries: ' + url);
}
