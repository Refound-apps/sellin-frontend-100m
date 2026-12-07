import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { Database, Json } from '@/lib/database.types';
import {
  DraftParametersMap,
  GradingGrade,
  normalizeDraftRow,
  PriceComparable,
  sanitizeBazosTitle,
  sanitizeImageUrlList,
} from '@/lib/quickCreate';
import { resolveCallerOfferScope } from '@/lib/offerScope';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type OfferDraftUpdate = Database['public']['Tables']['offer_drafts']['Update'];

const MAX_IMAGES_FOR_AI = 8;
const MAX_AUDIO_BASE64_LEN = 2_100_000; // ~1.5 MB raw audio
const HOURLY_RATE_LIMIT = 60;

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
]);

interface CategoryOption {
  id: number;
  section: string;
  name: string;
  bazos: string;
}

let cachedCategories: { items: CategoryOption[]; fetchedAt: number } | null = null;
const CATEGORY_CACHE_TTL_MS = 10 * 60 * 1000;

async function loadCategoryOptions(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<CategoryOption[]> {
  if (cachedCategories && Date.now() - cachedCategories.fetchedAt < CATEGORY_CACHE_TTL_MS) {
    return cachedCategories.items;
  }

  const { data, error } = await supabase
    .from('offer_category')
    .select('id, section, name, bazos')
    .order('section', { ascending: true })
    .order('name', { ascending: true });

  if (error || !data) {
    console.error('[ai/analyze-product] Failed to load offer_category:', error);
    return cachedCategories?.items || [];
  }

  const items: CategoryOption[] = data.map((row) => ({
    id: row.id,
    section: row.section || 'Ostatní',
    name: row.name || 'Ostatní',
    bazos: row.bazos || `${row.section || 'Ostatní'};${row.name || 'Ostatní'}`,
  }));

  cachedCategories = { items, fetchedAt: Date.now() };
  return items;
}

/** Pick up to MAX_IMAGES_FOR_AI evenly distributed photos (always keeping first 2 and last). */
function selectImagesForAi(urls: string[]): string[] {
  if (urls.length <= MAX_IMAGES_FOR_AI) return urls;
  const picked = new Set<number>([0, 1, urls.length - 1]);
  const step = (urls.length - 1) / (MAX_IMAGES_FOR_AI - 1);
  for (let i = 0; i < MAX_IMAGES_FOR_AI; i++) {
    picked.add(Math.round(i * step));
    if (picked.size >= MAX_IMAGES_FOR_AI) break;
  }
  return Array.from(picked)
    .sort((a, b) => a - b)
    .slice(0, MAX_IMAGES_FOR_AI)
    .map((idx) => urls[idx]);
}

type OpenRouterContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: string } };

function audioMimeToOpenRouterFormat(mime: string): string {
  switch (mime) {
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a':
      return 'm4a';
    case 'audio/mpeg':
    case 'audio/mp3':
      return 'mp3';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/wav':
      return 'wav';
    case 'audio/aac':
      return 'aac';
    case 'audio/webm':
    default:
      return 'webm';
  }
}

async function fetchImageAsOpenRouterPart(
  url: string
): Promise<{ type: 'image_url'; image_url: { url: string } } | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) return null;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > 8 * 1024 * 1024) {
      return null;
    }
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return {
      type: 'image_url',
      image_url: {
        url: `data:${contentType};base64,${base64}`,
      },
    };
  } catch (err) {
    console.warn('[ai/analyze-product] Failed to fetch R2 image:', url, err);
    return null;
  }
}

interface GeminiProductResponse {
  vertical?: string;
  voice_transcript?: string | null;
  price_from_voice?: boolean;
  grading?: {
    grade?: string;
    grade_label?: string;
    condition_notes?: string;
  };
  parameters?: Record<
    string,
    {
      value?: string | number | null;
      confidence?: string;
    }
  >;
  needs_check?: string[];
  title?: string;
  description?: string;
  estimated_price_czk?: number | null;
  price_unit?: string;
  category_id?: number | null;
  search_terms?: string[];
}

function buildSystemPrompt(categories: CategoryOption[]): string {
  const catLines = categories
    .map((c) => `${c.id}: ${c.section} > ${c.name}`)
    .join('\n');

  return `Jsi špičkový český re-commerce specialista a odhadce použitého zboží (zejména pneumatiky, ALU a plechové disky, kompletní kola, autodíly, elektronika, nářadí a bazarové zboží) pro platformu Prodejomat.cz / Sellin.cz.

Analyzuj přiložené fotografie (a případnou krátkou hlasovou poznámku prodejce) a vrať ČISTÝ JSON objekt bez markdown bloků.

KLÍČOVÁ PRAVIDLA (PŘÍSNĚ DODRŽUJ):
1. ZAMĚŘENÍ NA POPŘEDÍ: Analyzuj výhradně hlavní produkt v popředí. Ignoruj ostatní věci naskládané ve skladu nebo v pozadí.
2. PRIORITA HLASOVKY: Pokud je přiloženo audio od prodejce, přepiš ho do "voice_transcript". Údaje řečené prodejcem (počet kusů, rozteč, vzorek v mm, skryté vady, cena) mají ABSOLUTNÍ PŘEDNOST před vizuálním odhadem. Pokud prodejce řekl cenu, nastav "price_from_voice": true a tuto cenu dej do "estimated_price_czk".
3. ZÁKAZ HALUCINACÍ (HONEST AI):
   - Každý parametr v "parameters" má strukturu { "value": string|number|null, "confidence": "verified" | "estimated" | "missing" }.
   - "verified" = hodnota je jasně čitelná na fotce (bočnice pneu, vyražený kód na disku, štítek dílu) NEBO ji prodejce řekl v hlasovce.
   - "estimated" = vizuálně pravděpodobný odhad (např. odhad vzorku bez měrky, odhad typu disku).
   - "missing" = údaj nelze spolehlivě přečíst a prodejce ho neřekl. NIKDY si nevymýšlej rozteč (PCD typu 5x112 vs 5x100 vs 5x114.3), ET, OEM číslo ani počet kusů, pokud nejsou vidět nebo řečené! Nastav value: null, confidence: "missing" a přidej klíč do "needs_check".
   - U pneu/disků/kol: pokud na fotce není jasně vidět všechny kusy sady (např. jsou vyfocené jen 1 nebo 2 detaily jednoho kola) a nebylo řečeno v hlasovce, přidej "quantity" do "needs_check".
   - Pokud nebyla cena řečena v hlasovce, vždy přidej "price" do "needs_check".
4. GRADING STAVU (A / B / C):
   - "A": Top stav / zánovní / minimální opotřebení (pneu cca 7+ mm, disky bez škrábanců).
   - "B": Dobrý stav / běžné provozní opotřebení (pneu cca 5-6.5 mm, drobné oděrky).
   - "C": Výraznější opotřebení / kosmetické vady / odřené lemy / na dojetí či renovaci (pneu pod 4.5 mm).
5. TITULEK (BAZOŠ-SAFE):
   - Česky, úderný, vyhledávatelný, MAXIMÁLNĚ 60 ZNAKŮ.
   - ZÁKAZ EMOJI a speciálních symbolů v titulku.
   - U ALU disků vždy začínej slovem "Alu" (např. "Alu disky Škoda 5x112 R16" nebo "Alu kola VW 16 + letní pneu 205/55 R16").
   - U plechových disků začínej "Plechové disky...".
   - U samotných pneu uveď sezónu, značku a rozměr (např. "Zimní pneu Continental 205/55 R16 91H - 4 ks").
   - Do titulku piš jen ověřené parametry, nikdy nehalucinované.
6. POPIS ("description"):
   - Přehledný český prodejní text s odrážkami (- ...), parametry, stavem (Grading A/B/C), popisem případných oděrek a profesionálním zakončením (možnost osobního převzetí / zaslání dle domluvy).
7. CENA ("estimated_price_czk"):
   - Realistická bazarová cena v CZK pro český trh (Bazoš/Sbazar) jako celé číslo zaokrouhlené na stovky.
   - Uveď "price_unit": "set" (pokud jde o sadu 2/4 ks) nebo "piece" (pokud 1 ks).
8. KATEGORIE ("category_id"):
   - Vyber PŘESNÉ číselné ID ze seznamu kategorií níže. Pro pneumatiky, disky i kompletní kola použij kategorii Auto > Pneumatiky, kola (pokud existuje).

DOSTUPNÉ KATEGORIE (ID: Sekce > Název):
${catLines}

POŽADOVANÉ JSON SCHÉMA:
{
  "vertical": "tires" | "wheels_rims" | "complete_wheels" | "auto_parts" | "electronics" | "tools" | "general",
  "voice_transcript": string | null,
  "price_from_voice": boolean,
  "grading": {
    "grade": "A" | "B" | "C",
    "grade_label": "Grade A (Jako nové)" | "Grade B (Dobrý stav)" | "Grade C (Opotřebené / na dojetí)",
    "condition_notes": string
  },
  "parameters": {
    "brand": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "model": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "size": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "season": { "value": "Zimní"|"Letní"|"Celoroční"|null, "confidence": "verified"|"estimated"|"missing" },
    "tread_depth_mm": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "speed_load_index": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "dot": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "quantity": { "value": number|null, "confidence": "verified"|"estimated"|"missing" },
    "rim_type": { "value": "ALU"|"Plechové"|null, "confidence": "verified"|"estimated"|"missing" },
    "pcd": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "rim_size": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "width_et": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "part_name": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "car_brand": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "car_model": { "value": string|null, "confidence": "verified"|"estimated"|"missing" },
    "oem_code": { "value": string|null, "confidence": "verified"|"estimated"|"missing" }
  },
  "needs_check": string[],
  "title": string,
  "description": string,
  "estimated_price_czk": number,
  "price_unit": "set" | "piece",
  "category_id": number,
  "search_terms": string[]
}
V "parameters" uveď pouze pole relevantní pro danou vertikálu (nevyplňuj pneu pole pro elektroniku apod.).`;
}

function parseGeminiJson(text: string): GeminiProductResponse {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(candidate) as GeminiProductResponse;
}

function sanitizeParameters(
  raw: GeminiProductResponse['parameters']
): DraftParametersMap {
  const out: DraftParametersMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') continue;
    const rawVal = entry.value;
    const val =
      typeof rawVal === 'string'
        ? rawVal.trim() || null
        : typeof rawVal === 'number' && Number.isFinite(rawVal)
          ? rawVal
          : null;
    const conf =
      entry.confidence === 'verified' ||
      entry.confidence === 'estimated' ||
      entry.confidence === 'missing'
        ? entry.confidence
        : val !== null
          ? 'estimated'
          : 'missing';
    // Skip empty non-missing noise
    if (val === null && conf !== 'missing') continue;
    out[key] = { value: val, confidence: conf };
  }
  return out;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.max(100, Math.round(raw / 100) * 100);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Neautorizováno' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const draftId = typeof body?.draftId === 'string' ? body.draftId.trim() : '';
    if (!draftId) {
      return NextResponse.json({ success: false, error: 'Chybí draftId.' }, { status: 400 });
    }

    // Load draft (RLS guarantees ownership or admin)
    const { data: draftRow, error: draftErr } = await supabase
      .from('offer_drafts')
      .select('*')
      .eq('id', draftId)
      .maybeSingle();

    if (draftErr || !draftRow) {
      return NextResponse.json(
        { success: false, error: 'Koncept nebyl nalezen nebo k němu nemáte přístup.' },
        { status: 404 }
      );
    }

    const { isAdmin } = await resolveCallerOfferScope(supabase, user);

    // Hourly fair-use rate limit (skip for admins)
    if (!isAdmin) {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from('offer_drafts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', oneHourAgo);

      if (typeof count === 'number' && count > HOURLY_RATE_LIMIT) {
        return NextResponse.json(
          {
            success: false,
            error: `Dosažen hodinový limit ${HOURLY_RATE_LIMIT} AI analýz. Zkuste to prosím za chvíli.`,
          },
          { status: 429 }
        );
      }
    }

    // Validate stored image URLs against allowed Cloudflare R2 origin (SSRF guard)
    const validatedUrls = sanitizeImageUrlList(draftRow.images, 20);
    if (validatedUrls.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Koncept neobsahuje žádné platné fotografie z úložiště R2.' },
        { status: 400 }
      );
    }

    const openRouterApiKey = (process.env.OPENROUTER_API_KEY || '').trim();
    if (!openRouterApiKey) {
      const errUpdate: OfferDraftUpdate = {
        status: 'error',
        error_message:
          'Chybí OPENROUTER_API_KEY v konfiguraci serveru (.env.local / Vercel). Doplňte klíč z OpenRouteru pro aktivaci AI rozpoznávání.',
      };
      await supabase.from('offer_drafts').update(errUpdate).eq('id', draftId);
      return NextResponse.json(
        {
          success: false,
          error: errUpdate.error_message,
        },
        { status: 503 }
      );
    }

    const openRouterModel =
      (process.env.OPENROUTER_MODEL || '').trim() || 'google/gemini-2.5-flash';

    // Validate optional audio payload
    let audioPart: { type: 'input_audio'; input_audio: { data: string; format: string } } | null =
      null;
    if (typeof body?.audioBase64 === 'string' && body.audioBase64.trim()) {
      const rawAudio = body.audioBase64.trim();
      const cleanedBase64 = rawAudio.includes(',') ? rawAudio.split(',')[1] : rawAudio;
      if (cleanedBase64.length > MAX_AUDIO_BASE64_LEN) {
        return NextResponse.json(
          { success: false, error: 'Hlasová poznámka je příliš dlouhá (max 15 s / 1.5 MB).' },
          { status: 400 }
        );
      }
      const rawMime = String(body?.audioMimeType || 'audio/webm')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
        return NextResponse.json(
          { success: false, error: `Nepodporovaný formát audia (${rawMime}).` },
          { status: 400 }
        );
      }
      audioPart = {
        type: 'input_audio',
        input_audio: {
          data: cleanedBase64,
          format: audioMimeToOpenRouterFormat(rawMime),
        },
      };
    }

    // Mark analyzing
    const analyzingUpdate: OfferDraftUpdate = {
      status: 'analyzing',
      error_message: null,
    };
    await supabase.from('offer_drafts').update(analyzingUpdate).eq('id', draftId);

    // Fetch up to 8 images from R2 + categories in parallel
    const selectedUrls = selectImagesForAi(validatedUrls);
    const [imagePartsRaw, categories] = await Promise.all([
      Promise.all(selectedUrls.map((u) => fetchImageAsOpenRouterPart(u))),
      loadCategoryOptions(supabase),
    ]);

    const imageParts = imagePartsRaw.filter(
      (p): p is { type: 'image_url'; image_url: { url: string } } => p !== null
    );

    if (imageParts.length === 0) {
      const failUpdate: OfferDraftUpdate = {
        status: 'error',
        error_message: 'Nepodařilo se načíst fotografie z úložiště R2 pro AI analýzu.',
      };
      await supabase.from('offer_drafts').update(failUpdate).eq('id', draftId);
      return NextResponse.json({ success: false, error: failUpdate.error_message }, { status: 502 });
    }

    const userContent: OpenRouterContentPart[] = [
      {
        type: 'text',
        text: `Počet fotek produktu celkem: ${validatedUrls.length} (analyzuješ ${imageParts.length} vybraných záběrů).${
          audioPart
            ? ' Je přiložena hlasová poznámka prodejce – přepiš ji a řiď se jí s nejvyšší prioritou.'
            : ''
        } Vytvoř kompletní produktovou kartu v JSON.`,
      },
      ...imageParts,
    ];

    if (audioPart) {
      userContent.push(audioPart);
    }

    const openRouterRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openRouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://prodejomat.cz',
        'X-Title': 'Prodejomat AI Photo Intake',
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: openRouterModel,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        reasoning: {
          max_tokens: 256,
        },
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt(categories),
          },
          {
            role: 'user',
            content: userContent,
          },
        ],
      }),
    });

    if (!openRouterRes.ok) {
      const errText = await openRouterRes.text().catch(() => '');
      console.error(
        '[ai/analyze-product] OpenRouter HTTP error:',
        openRouterRes.status,
        errText.slice(0, 400)
      );
      const failUpdate: OfferDraftUpdate = {
        status: 'error',
        error_message:
          openRouterRes.status === 429
            ? 'AI služba (OpenRouter) je dočasně vytížená. Zkuste analýzu za pár vteřin znovu.'
            : openRouterRes.status === 402
              ? 'Na OpenRouter účtu došel kredit. Dobijte prosím kredit a zkuste to znovu.'
              : 'AI analýza přes OpenRouter selhala. Fotografie jsou bezpečně uložené — zkuste analýzu spustit znovu.',
      };
      await supabase.from('offer_drafts').update(failUpdate).eq('id', draftId);
      return NextResponse.json({ success: false, error: failUpdate.error_message }, { status: 502 });
    }

    const openRouterPayload = await openRouterRes.json();
    const rawContent = openRouterPayload?.choices?.[0]?.message?.content;
    const rawText: string =
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent.map((part: { text?: string }) => part?.text || '').join('')
          : '';

    if (!rawText.trim()) {
      const failUpdate: OfferDraftUpdate = {
        status: 'error',
        error_message: 'AI nevrátila žádnou odpověď. Zkuste analýzu zopakovat.',
      };
      await supabase.from('offer_drafts').update(failUpdate).eq('id', draftId);
      return NextResponse.json({ success: false, error: failUpdate.error_message }, { status: 502 });
    }

    let parsed: GeminiProductResponse;
    try {
      parsed = parseGeminiJson(rawText);
    } catch (parseErr) {
      console.error('[ai/analyze-product] Failed to parse Gemini JSON:', parseErr, rawText.slice(0, 400));
      const failUpdate: OfferDraftUpdate = {
        status: 'error',
        error_message: 'Nepodařilo se zpracovat výstup AI. Zkuste analýzu zopakovat.',
      };
      await supabase.from('offer_drafts').update(failUpdate).eq('id', draftId);
      return NextResponse.json({ success: false, error: failUpdate.error_message }, { status: 502 });
    }

    const parameters = sanitizeParameters(parsed.parameters);

    // Build search terms for anonymized price benchmark from offer_pg
    const searchTerms = Array.from(
      new Set(
        [
          ...(Array.isArray(parsed.search_terms) ? parsed.search_terms : []),
          typeof parameters.size?.value === 'string' ? parameters.size.value : null,
          typeof parameters.brand?.value === 'string' ? parameters.brand.value : null,
          typeof parameters.pcd?.value === 'string' ? parameters.pcd.value : null,
          typeof parameters.part_name?.value === 'string' ? parameters.part_name.value : null,
          typeof parameters.car_model?.value === 'string' ? parameters.car_model.value : null,
        ]
          .filter((x): x is string => typeof x === 'string' && x.trim().length >= 2)
          .map((x) => x.trim())
      )
    ).slice(0, 5);

    let priceComparables: PriceComparable[] = [];
    if (searchTerms.length > 0) {
      const { data: compData, error: compErr } = await supabase.rpc('get_price_comparables', {
        search_terms: searchTerms,
        preferred_email: draftRow.bb_email,
        max_rows: 5,
      });
      if (!compErr && Array.isArray(compData)) {
        priceComparables = compData
          .filter((r) => r && typeof r.title === 'string' && typeof r.price === 'number')
          .map((r) => ({
            title: r.title,
            price: Math.round(r.price),
            is_own: Boolean(r.is_own),
          }));
      }
    }

    // Validate category_id exists in offer_category
    const validCatIds = new Set(categories.map((c) => c.id));
    let resolvedCategoryId: number | null =
      typeof parsed.category_id === 'number' && validCatIds.has(parsed.category_id)
        ? parsed.category_id
        : null;

    if (!resolvedCategoryId) {
      const v = parsed.vertical || '';
      if (v === 'tires' || v === 'wheels_rims' || v === 'complete_wheels') {
        resolvedCategoryId =
          categories.find((c) => c.id === 45)?.id ||
          categories.find((c) => /pneumatiky|kola/i.test(c.name))?.id ||
          null;
      } else if (v === 'auto_parts') {
        resolvedCategoryId =
          categories.find((c) => c.id === 34)?.id ||
          categories.find((c) => /náhradní díly/i.test(c.name))?.id ||
          null;
      }
      if (!resolvedCategoryId && categories.length > 0) {
        resolvedCategoryId =
          categories.find((c) => c.section === 'Ostatní')?.id || categories[0].id;
      }
    }

    // Resolve price: voice note > AI estimate blended with comparables > comparable median
    const aiPrice =
      typeof parsed.estimated_price_czk === 'number' &&
      Number.isFinite(parsed.estimated_price_czk) &&
      parsed.estimated_price_czk > 0
        ? Math.round(parsed.estimated_price_czk / 50) * 50
        : null;

    let finalPrice = aiPrice;
    if (!parsed.price_from_voice && priceComparables.length >= 2) {
      const compMedian = computeMedian(priceComparables.map((c) => c.price));
      if (!finalPrice && compMedian) {
        finalPrice = compMedian;
      }
    }

    const gradeRaw = String(parsed.grading?.grade || 'B').toUpperCase();
    const gradingGrade: GradingGrade =
      gradeRaw === 'A' || gradeRaw === 'B' || gradeRaw === 'C' ? gradeRaw : 'B';
    const gradingLabel =
      parsed.grading?.grade_label?.trim() ||
      (gradingGrade === 'A'
        ? 'Grade A (Jako nové)'
        : gradingGrade === 'B'
          ? 'Grade B (Dobrý stav)'
          : 'Grade C (Opotřebené / na dojetí)');

    const needsCheckSet = new Set<string>(
      Array.isArray(parsed.needs_check)
        ? parsed.needs_check.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        : []
    );

    // Ensure missing params are always surfaced in needs_check
    for (const [key, param] of Object.entries(parameters)) {
      if (param.confidence === 'missing') {
        needsCheckSet.add(key);
      }
    }
    if (!parsed.price_from_voice) {
      needsCheckSet.add('price');
    }

    const sanitizedTitle = sanitizeBazosTitle(parsed.title || 'Produkt k prodeji');
    const description = (parsed.description || '').trim();
    const priceUnit: 'set' | 'piece' | 'agreement' =
      parsed.price_unit === 'piece' ? 'piece' : 'set';

    const readyUpdate: OfferDraftUpdate = {
      status: 'ready',
      error_message: null,
      vertical: typeof parsed.vertical === 'string' ? parsed.vertical : 'general',
      voice_transcript:
        typeof parsed.voice_transcript === 'string' && parsed.voice_transcript.trim()
          ? parsed.voice_transcript.trim()
          : draftRow.voice_transcript,
      grading_grade: gradingGrade,
      grading_label: gradingLabel,
      condition_notes: parsed.grading?.condition_notes?.trim() || null,
      parameters: parameters as unknown as Json,
      needs_check: Array.from(needsCheckSet) as unknown as Json,
      title: sanitizedTitle,
      description,
      price: finalPrice,
      price_unit: priceUnit,
      price_agreement: false,
      price_comparables: priceComparables as unknown as Json,
      category_id: resolvedCategoryId,
    };

    const { data: updatedRow, error: updateErr } = await supabase
      .from('offer_drafts')
      .update(readyUpdate)
      .eq('id', draftId)
      .select('*')
      .single();

    if (updateErr || !updatedRow) {
      console.error('[ai/analyze-product] Failed to save analyzed draft:', updateErr);
      return NextResponse.json(
        { success: false, error: 'Nepodařilo se uložit výsledky AI analýzy.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      draft: normalizeDraftRow(updatedRow as unknown as Record<string, unknown>),
    });
  } catch (err: unknown) {
    console.error('[ai/analyze-product] Unexpected error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Chyba při AI analýze produktu.',
      },
      { status: 500 }
    );
  }
}
