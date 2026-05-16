import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  text: z.string().min(1).max(20000),
  kind: z.enum(["post", "comment"]).default("post"),
});

type Result = { flagged: boolean; reason?: string };

const SYSTEM = `You are a content moderator for "Unsaid", a safe anonymous community for sharing thoughts, struggles, art and reflection.
Decide if the user's text contains any of: hate speech, slurs, harassment of an individual, sexual content involving minors, explicit sexual content, threats of violence, or doxxing.
Venting, sadness, swearing, mentions of self-harm in a personal way, dark humour, or strong opinions are NOT flagged.
Respond with ONLY a JSON object: {"flagged": boolean, "reason": string}.
"reason" is a short 2-4 word category (e.g. "hate speech", "harassment", "threats"). If not flagged, reason is "".`;

export const moderateText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data }): Promise<Result> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) {
      // Fail open — never block users on infra error.
      return { flagged: false };
    }
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: `Kind: ${data.kind}\n\n${data.text}` },
          ],
          response_format: { type: "json_object" },
        }),
      });
      if (!res.ok) {
        console.error("moderation gateway error", res.status, await res.text());
        return { flagged: false };
      }
      const json: any = await res.json();
      const content = json?.choices?.[0]?.message?.content ?? "{}";
      const parsed = JSON.parse(content);
      if (parsed?.flagged === true) {
        return { flagged: true, reason: String(parsed.reason || "policy violation") };
      }
      return { flagged: false };
    } catch (e) {
      console.error("moderation failed", e);
      return { flagged: false };
    }
  });
