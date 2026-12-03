import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getFileBuffer } from "@/lib/storage";

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const STRICT_TEMPLATE_KEY_REGEX =
  /^templates\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string[] }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { key } = await context.params;
    const decodedSegments: string[] = [];
    for (const seg of key) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(seg);
      } catch {
        return NextResponse.json({ error: "Chave inválida." }, { status: 400 });
      }
      if (
        !decoded ||
        decoded.includes("..") ||
        decoded.includes("\\") ||
        decoded.includes("/")
      ) {
        return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
      }
      decodedSegments.push(decoded);
    }

    const joinedKey = decodedSegments.join("/");
    if (!STRICT_TEMPLATE_KEY_REGEX.test(joinedKey)) {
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
        "Cache-Control": "private, max-age=300",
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
