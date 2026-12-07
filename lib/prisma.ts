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
