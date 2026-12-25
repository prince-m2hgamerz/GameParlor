import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/firebase/admin";

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_LOCAL_BYTES = 2 * 1024 * 1024; // 2 MB locally
const MAX_INLINE_BYTES = 400 * 1024; // 400 KB inline data URL on serverless hosts (stays safely under Firestore 1MB doc cap)

export async function POST(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Sign in required to upload images." }, { status: 401 });

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Image file missing." }, { status: 400 });
    }
    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json({ error: "Only PNG, JPG, and WebP images are allowed." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // On Vercel serverless (ephemeral read-only disk), return a validated inline data URL
    // so cover & dispute evidence uploads persist reliably inside Firestore without extra bucket billing.
    if (process.env.VERCEL === "1" || process.env.DISABLE_LOCAL_UPLOADS === "1") {
      if (buffer.length > MAX_INLINE_BYTES) {
        return NextResponse.json(
          { error: "On cloud hosting, upload images up to 400 KB or paste an https:// image URL." },
          { status: 400 }
        );
      }
      const dataUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
      return NextResponse.json({ ok: true, url: dataUrl });
    }

    if (buffer.length > MAX_LOCAL_BYTES) {
      return NextResponse.json({ error: "Image must be 2 MB or smaller." }, { status: 400 });
    }

    const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads");
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const filename = `img_${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
    const fullPath = path.join(/*turbopackIgnore: true*/ dir, filename);
    fs.writeFileSync(/*turbopackIgnore: true*/ fullPath, buffer);

    return NextResponse.json({ ok: true, url: `/api/tournaments/media/${filename}` });
  } catch (err) {
    console.error("[media-upload]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
