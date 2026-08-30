import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * AI card identification endpoint. Receives a photo of a Hot Wheels card (or
 * loose car), asks Claude to read the printed details, and returns them as
 * structured JSON. The Anthropic API key lives only here, server-side.
 *
 * Security: when Supabase is configured the caller must present a valid
 * Supabase access token, so only the signed-in owner can spend API credits.
 */

export const maxDuration = 60;

const ALLOWED_MEDIA = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BASE64_CHARS = 6_000_000; // ~4.5 MB image; client compresses well below

const CardSchema = z.object({
  model_name: z
    .string()
    .nullable()
    .describe("The car's model name as printed, e.g. 'Nissan Skyline GT-R (R32)'"),
  manufacturer: z
    .string()
    .nullable()
    .describe("Real-world vehicle maker, e.g. 'Nissan'"),
  release_year: z
    .number()
    .nullable()
    .describe("Hot Wheels release year printed on the card (often near the copyright), not the real car's year"),
  series_name: z
    .string()
    .nullable()
    .describe("Series printed on the card, e.g. 'HW Turbo', 'Car Culture'"),
  collector_number: z
    .string()
    .nullable()
    .describe("Collector number, e.g. '084'"),
  series_number: z
    .string()
    .nullable()
    .describe("Position within the series, e.g. '4/10'"),
  mainline_number: z
    .string()
    .nullable()
    .describe("Mainline number, e.g. '84/250'"),
  colour: z.string().nullable().describe("The car's main body colour"),
  category: z
    .string()
    .nullable()
    .describe("Short category if obvious, e.g. 'JDM', 'Muscle', 'Exotic'"),
  flags: z.object({
    is_mainline: z.boolean(),
    is_premium: z.boolean(),
    is_treasure_hunt: z.boolean(),
    is_super_treasure_hunt: z.boolean(),
    is_chase: z.boolean(),
    is_zamac: z.boolean(),
    is_rlc: z.boolean(),
    is_error: z.boolean(),
    is_custom: z.boolean(),
  }),
  confidence: z
    .enum(["high", "medium", "low"])
    .describe("How confident you are in the reading overall"),
});

const PROMPT = `Identify this Hot Wheels car from the photo (usually a carded blister pack; sometimes a loose car).

Read the printed card details exactly as shown — do not guess values that aren't visible; use null for anything you can't read. Notes:
- release_year is the Hot Wheels release year (often in small print / copyright), not the real vehicle's model year.
- Treasure Hunts show a circled flame logo on the car or card art; Super Treasure Hunts additionally have spectraflame paint and Real Riders rubber tyres, with a "TH" behind the car artwork.
- Premium lines (Car Culture, Boulevard, Fast & Furious, etc.) have metal bases and Real Riders; mainlines are the standard $2-4 basic cards.
- Zamac cars are unpainted bare metal. Set a flag true only when you actually see evidence for it.`;

function unauthorized(message: string) {
  return NextResponse.json({ error: message }, { status: 401 });
}

async function verifyCaller(request: Request): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Local-only deployments have no auth system; the route is then only as
  // reachable as the deployment itself.
  if (!url || !anonKey) return null;
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");
  if (!token) return "Sign in to use photo identification.";
  const supabase = createClient(url, anonKey);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return "Session expired — sign in again.";
  return null;
}

export async function GET() {
  return NextResponse.json({
    enabled: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Photo identification isn't configured on this deployment." },
      { status: 503 },
    );
  }
  const authError = await verifyCaller(request);
  if (authError) return unauthorized(authError);

  let body: { image?: unknown; media_type?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const image = body.image;
  const mediaType = body.media_type;
  if (
    typeof image !== "string" ||
    image.length === 0 ||
    image.length > MAX_BASE64_CHARS ||
    typeof mediaType !== "string" ||
    !ALLOWED_MEDIA.has(mediaType)
  ) {
    return NextResponse.json(
      { error: "Send a JPEG, PNG or WebP photo under 4 MB." },
      { status: 400 },
    );
  }

  const client = new Anthropic();
  try {
    const response = await client.messages.parse({
      model: "claude-opus-5",
      max_tokens: 2000,
      output_config: {
        format: zodOutputFormat(CardSchema),
        effort: "medium",
      },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as "image/jpeg" | "image/png" | "image/webp",
                data: image,
              },
            },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return NextResponse.json(
        { error: "Couldn't read this photo — try a clearer shot of the card front." },
        { status: 502 },
      );
    }
    return NextResponse.json(response.parsed_output);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json(
        { error: "Identification is busy — try again in a moment." },
        { status: 429 },
      );
    }
    if (err instanceof Anthropic.APIError) {
      return NextResponse.json(
        { error: "Identification service error — try again." },
        { status: 502 },
      );
    }
    throw err;
  }
}
