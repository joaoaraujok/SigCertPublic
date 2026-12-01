import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || "admin@sigcert.local")
    .trim()
    .toLowerCase();
  const name = (process.env.ADMIN_NAME || "Administrador SigCert").trim();
  const password = process.env.ADMIN_PASSWORD || "Admin@123456";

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
