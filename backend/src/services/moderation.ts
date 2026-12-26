import { env } from '../config/env';

export interface ModerationResult {
  allowed: boolean;
  reason: string;
  source: 'gemini' | 'local';
}

const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(fuck\w*|shit\w*|bitch\w*|asshole\w*|bastard\w*|dickhead\w*|cunt\w*|slut\w*|whore\w*|motherfuck\w*)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill)\b/i,
  /\b(idiot|moron|loser|stupid)\s+(scum|trash)\b/i,
  /\b(nigger\w*|faggot\w*|retard\w*)\b/i
];

export function runLocalModeration(text: string): ModerationResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty', source: 'local' };
  }

  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message contains abusive or offensive language',
        source: 'local'
      };
    }
  }

  return { allowed: true, reason: 'ok', source: 'local' };
}

interface GeminiClient {
  models: {
    generateContent(args: unknown): Promise<{ text?: string }>;
  };
}

let geminiClient: GeminiClient | null = null;
let geminiLoadWarned = false;

async function getGeminiClient(): Promise<GeminiClient | null> {
  if (!env.geminiApiKey) return null;
  if (geminiClient) return geminiClient;

  try {
    const module = await import('@google/genai');
    geminiClient = new module.GoogleGenAI({ apiKey: env.geminiApiKey }) as GeminiClient;
    return geminiClient;
  } catch (err) {
    if (!geminiLoadWarned) {
      geminiLoadWarned = true;
      console.warn('[Moderation] Gemini unavailable; using local filter:', (err as Error).message);
    }
    return null;
  }
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  // Always run deterministic safety filter first
  const local = runLocalModeration(text);
  if (!local.allowed) {
    return local;
  }

  const client = await getGeminiClient();
  if (!client) {
    return local;
  }

  try {
    // Only send the raw message text — never send any private user info
    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `You are a sports chat moderator for a cricket fan chat.
Classify whether the following message is safe for a public sports fan chat.
Reject hate speech, slurs, harassment, threats, explicit sexual content, or severe profanity.
Allow normal cricket banter and excitement (e.g., "What a six!", "Terrible bowling", "Bowled him!").
Respond ONLY with valid JSON: {"allowed": true|false, "reason": "short reason"}.

Message: ${JSON.stringify(text)}`
            }
          ]
        }
      ]
    });

    const raw = response.text?.trim() || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { allowed?: boolean; reason?: string };
      if (typeof parsed.allowed === 'boolean') {
        return {
          allowed: parsed.allowed,
          reason: parsed.reason || (parsed.allowed ? 'ok' : 'Flagged by AI moderation'),
          source: 'gemini'
        };
      }
    }
  } catch (err) {
    console.warn('[Moderation] Gemini fallback to local filter:', (err as Error).message);
  }

  return local;
}
