import fs from "fs/promises";
import path from "path";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export type StorageDriver = "local" | "s3";

function getStorageDriver(): StorageDriver {
  const driver = (process.env.STORAGE_DRIVER || "local").trim().toLowerCase();
  return driver === "s3" ? "s3" : "local";
}

function getLocalBaseDir(): string {
  return path.resolve(process.cwd(), "storage");
}

function sanitizeKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    /[\x00-\x1f\x7f]/.test(normalized)
  ) {
    throw new Error("Chave de armazenamento inválida.");
  }
  return normalized;
}

function resolveSafeLocalPath(key: string): string {
  const baseDir = getLocalBaseDir();
  const cleanKey = sanitizeKey(key);
  const fullPath = path.resolve(baseDir, cleanKey);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    throw new Error("Caminho de armazenamento fora do diretório permitido.");
  }
  return fullPath;
}

let s3ClientInstance: S3Client | null = null;

function getS3Client(): S3Client {
  if (s3ClientInstance) return s3ClientInstance;

  const endpoint = process.env.S3_ENDPOINT;
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || "";
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true";

  s3ClientInstance = new S3Client({
    region,
    endpoint: endpoint || undefined,
    forcePathStyle,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return s3ClientInstance;
}

function getS3Bucket(): string {
  return process.env.S3_BUCKET || "sigcert";
}

let bucketChecked = false;

async function ensureS3Bucket(): Promise<void> {
  if (bucketChecked) return;
  const client = getS3Client();
  const bucket = getS3Bucket();
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    bucketChecked = true;
  } catch {
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
    } catch {
      // Ignora se outro worker criou simultaneamente (BucketAlreadyOwnedByYou)
    }
    bucketChecked = true;
  }
}

export async function uploadFile(
  key: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const cleanKey = sanitizeKey(key);
  const driver = getStorageDriver();

  if (driver === "s3") {
    await ensureS3Bucket();
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getS3Bucket(),
        Key: cleanKey,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return cleanKey;
  }

  const filePath = resolveSafeLocalPath(cleanKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return cleanKey;
}

export async function getFileBuffer(key: string): Promise<Buffer> {
  const cleanKey = sanitizeKey(key);
  const driver = getStorageDriver();

  if (driver === "s3") {
    const client = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: getS3Bucket(),
        Key: cleanKey,
      }),
    );

    if (!res.Body) {
      throw new Error(`Objeto não encontrado no S3: ${cleanKey}`);
    }

    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  const filePath = resolveSafeLocalPath(cleanKey);
  return fs.readFile(filePath);
}

export async function deleteFile(key: string): Promise<void> {
  const cleanKey = sanitizeKey(key);
  const driver = getStorageDriver();

  if (driver === "s3") {
    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: getS3Bucket(),
        Key: cleanKey,
      }),
    );
    return;
  }

  const filePath = resolveSafeLocalPath(cleanKey);
  await fs.rm(filePath, { force: true });
}

export function getAssetProxyUrl(key: string): string {
  if (!key) return "";
  const cleanKey = sanitizeKey(key);
  const encodedSegments = cleanKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/api/storage/${encodedSegments}`;
}
