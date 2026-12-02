import { GoogleGenAI, Type } from '@google/genai';
import type { AiConfig, BusinessProfile, NicheTemplate, ReviewItem } from '../src/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function checkBannedClaims(text: string, bannedClaims: string[]): string | null {
  const lower = text.toLowerCase();
  for (const claim of bannedClaims) {
    if (claim.trim() && lower.includes(claim.trim().toLowerCase())) {
      return `Flagged policy phrase: "${claim}"`;
    }
  }
  return null;
}

export async function generatePostDraft(params: {
  profile: BusinessProfile;
  niche: NicheTemplate;
  aiConfig: AiConfig;
  topic: string;
  language: string;
  tone: string;
}): Promise<{
  title: string;
  caption: string;
  cta: string;
  imagePrompt: string;
  flaggedReason: string | null;
  tokens: number;
}> {
  const ai = getAiClient();
  const model = params.aiConfig.model || 'gemini-4-hydrogen';

  const systemInstruction = [
    'You are the GMB Growth AI Content Engine for Google Business Profile updates.',
    'STRICT COMPLIANCE GUARDRAILS:',
    '- Use ONLY the verified business facts provided below.',
    '- NEVER invent services, credentials, prices, discounts, or awards.',
    '- NEVER promise or imply #1 Google ranking or guaranteed outcomes.',
    `- Niche compliance rules: ${params.niche.complianceRules}`,
    `- Global guardrail: ${params.aiConfig.systemGuardrailNote}`,
    `- Avoid these banned claims: ${params.aiConfig.bannedClaims.join(', ')}`,
    'Keep captions concise (60-130 words), factual, helpful, and natural for local customers.',
  ].join('\n');

  const prompt = `Create a Google Business Profile post draft in ${params.language} with a "${params.tone}" tone.
Topic / Theme: ${params.topic}
Verified Business Facts:
- Name: ${params.profile.displayName}
- Category: ${params.profile.category}
- Address: ${params.profile.address}
- Service Area: ${params.profile.serviceArea}
- Hours: ${params.profile.hours}
- Services: ${params.profile.services.join(', ')}
- Description: ${params.profile.description}
- Niche Category: ${params.niche.category}

Return JSON with title, caption, cta (one of: Book, Call now, Learn more, Visit us, Get quote), and imagePrompt (realistic photo direction showing authentic business context without fake text overlays).`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          caption: { type: Type.STRING },
          cta: { type: Type.STRING },
          imagePrompt: { type: Type.STRING },
        },
        required: ['title', 'caption', 'cta', 'imagePrompt'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    title: string;
    caption: string;
    cta: string;
    imagePrompt: string;
  };
  const tokens = response.usageMetadata?.totalTokenCount ?? 450;
  const flaggedReason = checkBannedClaims(`${parsed.title} ${parsed.caption}`, params.aiConfig.bannedClaims);

  return {
    title: parsed.title || params.topic,
    caption: parsed.caption || '',
    cta: parsed.cta || 'Learn more',
    imagePrompt: parsed.imagePrompt || `Authentic daylight photo representing ${params.profile.category}`,
    flaggedReason,
    tokens,
  };
}

export async function generateSeoAudit(params: {
  profile: BusinessProfile;
  niche: NicheTemplate;
  aiConfig: AiConfig;
}): Promise<{
  items: Array<{
    category: 'Profile' | 'Categories' | 'Services' | 'Description' | 'Photos';
    title: string;
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  tokens: number;
}> {
  const ai = getAiClient();
  const model = params.aiConfig.model || 'gemini-4-hydrogen';

  const systemInstruction = [
    'You are the GMB Growth AI Local SEO Auditor.',
    'Analyze only the provided Google Business Profile fields and niche checklist.',
    'NEVER guarantee search rankings or invent unverified facts.',
    'Flag unknown or missing profile details clearly as actionable recommendations for owner approval.',
    `Niche compliance rules: ${params.niche.complianceRules}`,
  ].join('\n');

  const prompt = `Audit this Google Business Profile and produce 5 prioritized, concrete local SEO action items.
Profile:
- Display Name: ${params.profile.displayName}
- Category: ${params.profile.category}
- Address: ${params.profile.address}
- Service Area: ${params.profile.serviceArea}
- Phone: ${params.profile.phone}
- Website: ${params.profile.website}
- Hours: ${params.profile.hours}
- Description: ${params.profile.description}
- Services: ${params.profile.services.join(', ')}
- Attributes: ${params.profile.attributes.join(', ')}
Niche Audit Checklist (${params.niche.category}): ${params.niche.auditChecklist.join('; ')}`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: 'Must be one of: Profile, Categories, Services, Description, Photos',
            },
            title: { type: Type.STRING },
            recommendation: { type: Type.STRING },
            priority: { type: Type.STRING, description: 'high, medium, or low' },
          },
          required: ['category', 'title', 'recommendation', 'priority'],
        },
      },
    },
  });

  const raw = (response.text ?? '[]').trim();
  const parsed = JSON.parse(raw) as Array<{
    category: string;
    title: string;
    recommendation: string;
    priority: string;
  }>;

  const validCats = new Set(['Profile', 'Categories', 'Services', 'Description', 'Photos']);
  const validPriorities = new Set(['high', 'medium', 'low']);

  const items = parsed.slice(0, 6).map((item) => ({
    category: (validCats.has(item.category) ? item.category : 'Profile') as
      | 'Profile'
      | 'Categories'
      | 'Services'
      | 'Description'
      | 'Photos',
    title: item.title,
    recommendation: item.recommendation,
    priority: (validPriorities.has(item.priority) ? item.priority : 'medium') as 'high' | 'medium' | 'low',
  }));

  return {
    items,
    tokens: response.usageMetadata?.totalTokenCount ?? 520,
  };
}

export async function generateKeywordSuggestions(params: {
  profile: BusinessProfile;
  niche: NicheTemplate;
  city: string;
  aiConfig: AiConfig;
}): Promise<{
  keywords: Array<{ keyword: string; type: 'primary' | 'secondary' | 'niche' | 'geo'; groupTag: string }>;
  tokens: number;
}> {
  const ai = getAiClient();
  const model = params.aiConfig.model || 'gemini-4-hydrogen';

  const prompt = `Suggest 6 realistic local search keywords for this Google Business Profile.
Business: ${params.profile.displayName}
Category: ${params.profile.category}
Niche: ${params.niche.category}
City: ${params.city}
Service Area: ${params.profile.serviceArea}
Verified Services: ${params.profile.services.join(', ')}
Keyword Seeds: ${params.niche.keywordSeeds.join(', ')}
Only suggest keywords grounded in the verified services and location. Return JSON array of {keyword, type (primary|secondary|niche|geo), groupTag}.`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: 'Return factual local search keyword suggestions aligned with Google Business Profile policies.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            keyword: { type: Type.STRING },
            type: { type: Type.STRING },
            groupTag: { type: Type.STRING },
          },
          required: ['keyword', 'type', 'groupTag'],
        },
      },
    },
  });

  const raw = (response.text ?? '[]').trim();
  const parsed = JSON.parse(raw) as Array<{ keyword: string; type: string; groupTag: string }>;
  const validTypes = new Set(['primary', 'secondary', 'niche', 'geo']);

  return {
    keywords: parsed.slice(0, 6).map((k) => ({
      keyword: k.keyword,
      type: (validTypes.has(k.type) ? k.type : 'niche') as 'primary' | 'secondary' | 'niche' | 'geo',
      groupTag: k.groupTag || params.niche.category,
    })),
    tokens: response.usageMetadata?.totalTokenCount ?? 360,
  };
}

export async function generateReviewReplyDraft(params: {
  profile: BusinessProfile;
  niche: NicheTemplate;
  review: ReviewItem;
  language: string;
  aiConfig: AiConfig;
}): Promise<{
  replyDraft: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  flaggedSensitive: boolean;
  tokens: number;
}> {
  const ai = getAiClient();
  const model = params.aiConfig.model || 'gemini-4-hydrogen';

  const systemInstruction = [
    'You are the GMB Growth AI Review Assistant.',
    'Draft a polite, authentic owner reply in the requested language.',
    'RULES:',
    '- Never offer discounts, incentives, or ask customers to change or remove reviews.',
    '- Never reveal private customer data or invent resolutions not authorized by the owner.',
    '- If the review is a complaint (1-3 stars) or mentions safety, billing, medical, or legal issues, mark flaggedSensitive=true and write a calm, empathetic draft inviting offline contact via the verified business phone.',
    `- Niche tone: ${params.niche.tone}`,
  ].join('\n');

  const prompt = `Draft an owner reply for this Google review:
Business: ${params.profile.displayName} (Phone: ${params.profile.phone})
Reviewer: ${params.review.reviewerName}
Star Rating: ${params.review.starRating} / 5
Review Text: "${params.review.comment}"
Preferred Language: ${params.language}
Return JSON with replyDraft, sentiment (positive|neutral|negative), and flaggedSensitive (boolean).`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          replyDraft: { type: Type.STRING },
          sentiment: { type: Type.STRING },
          flaggedSensitive: { type: Type.BOOLEAN },
        },
        required: ['replyDraft', 'sentiment', 'flaggedSensitive'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    replyDraft: string;
    sentiment: string;
    flaggedSensitive: boolean;
  };
  const sentiment = (['positive', 'neutral', 'negative'].includes(parsed.sentiment)
    ? parsed.sentiment
    : params.review.starRating >= 4
      ? 'positive'
      : params.review.starRating === 3
        ? 'neutral'
        : 'negative') as 'positive' | 'neutral' | 'negative';

  return {
    replyDraft: parsed.replyDraft || '',
    sentiment,
    flaggedSensitive: Boolean(parsed.flaggedSensitive || params.review.starRating <= 3),
    tokens: response.usageMetadata?.totalTokenCount ?? 320,
  };
}
