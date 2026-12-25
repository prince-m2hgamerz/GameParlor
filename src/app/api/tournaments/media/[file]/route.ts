import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ file: string }> }
) {
  const { file } = await context.params;
  if (!/^img_\d+_[a-f0-9]+\.(png|jpg|webp)$/.test(file)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }
  const fullPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads", file);
  if (!fs.existsSync(/*turbopackIgnore: true*/ fullPath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const buf = fs.readFileSync(/*turbopackIgnore: true*/ fullPath);
  const ext = path.extname(file).toLowerCase();
  return new NextResponse(buf, {
    headers: {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
