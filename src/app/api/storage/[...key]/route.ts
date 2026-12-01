import { NextResponse, type NextRequest } from "next/server";
import { getFileBuffer } from "@/lib/storage";

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string[] }> },
) {
  try {
    const { key } = await context.params;
    const joinedKey = key.map((s) => decodeURIComponent(s)).join("/");

    // Somente ativos visuais de templates com extensão de imagem permitida são expostos
    if (
      !joinedKey.startsWith("templates/") ||
      joinedKey.includes("..") ||
      joinedKey.includes("\\")
    ) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }

    const ext = joinedKey.split(".").pop()?.toLowerCase() ?? "";
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return NextResponse.json(
        { error: "Tipo de arquivo não permitido." },
        { status: 403 },
      );
    }

    const buffer = await getFileBuffer(joinedKey);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Arquivo não encontrado." },
      { status: 404 },
    );
  }
}
