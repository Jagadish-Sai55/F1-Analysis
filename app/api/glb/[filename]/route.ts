import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const GLB_DIR = path.join(process.cwd(), "public", "glb");
const SAFE_GLB_REGEX = /^[a-z0-9-]+\.glb$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  if (!filename || !SAFE_GLB_REGEX.test(filename)) {
    return NextResponse.json({ error: "Invalid model name" }, { status: 400 });
  }

  const fullPath = path.join(GLB_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "3D Model not available" }, { status: 404 });
  }

  const buffer = await fs.promises.readFile(fullPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "model/gltf-binary",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
