// Satu-satunya tempat membuat koneksi database.
// File lain cukup menulis:  import { prisma } from '@/lib/prisma';
//
// Kenapa pakai globalThis?
// Saat "npm run dev", Next.js memuat ulang kode setiap kali file berubah.
// Tanpa trik ini, setiap reload membuat koneksi baru sampai MySQL kehabisan koneksi.
import { PrismaClient } from '@prisma/client';

const globalUntukPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

let client = globalUntukPrisma.prisma;
if (client === undefined) {
  client = new PrismaClient();
}

export const prisma: PrismaClient = client;

if (process.env.NODE_ENV !== 'production') {
  globalUntukPrisma.prisma = prisma;
}
