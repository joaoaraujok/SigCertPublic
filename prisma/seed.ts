import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { validateStrongPassword } from "../src/lib/security";

const prisma = new PrismaClient();

async function main() {
  const isProd = process.env.NODE_ENV === "production";
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD;

  if (isProd) {
    if (!envEmail || !envPassword) {
      throw new Error(
        "Em produção, ADMIN_EMAIL e ADMIN_PASSWORD devem ser definidos explicitamente no ambiente.",
      );
    }
    if (envPassword === "Admin@123456") {
      throw new Error(
        "Em produção, recuse o uso da senha padrão de desenvolvimento em ADMIN_PASSWORD.",
      );
    }
    const pwdCheck = validateStrongPassword(envPassword);
    if (!pwdCheck.valid) {
      throw new Error(
        `ADMIN_PASSWORD inválido para produção: ${pwdCheck.reason}`,
      );
    }
  }

  const email = envEmail || "admin@sigcert.local";
  const name = (process.env.ADMIN_NAME || "Administrador SigCert").trim();
  const password = envPassword || "Admin@123456";

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.adminUser.upsert({
    where: { email },
    update: { name, passwordHash, role: "SUPERADMIN" },
    create: {
      name,
      email,
      passwordHash,
      role: "SUPERADMIN",
    },
  });

  console.log(`Admin user ready: ${admin.email} (${admin.id})`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
