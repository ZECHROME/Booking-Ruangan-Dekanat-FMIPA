// Sesi login. Cookie httpOnly berisi "<userId>.<tanda tangan HMAC>".
// Data pengguna sekarang diambil dari DATABASE (tabel users), bukan dari data dummy.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHmac, timingSafeEqual } from 'crypto';
import { cariUserById } from '@/lib/db/user';
import { ROLE_HOME } from '@/lib/constants';
import type { Role, User } from '@/types';

const COOKIE = 'session';
const MAX_AGE = 60 * 60 * 8; // 8 jam

const secret = () => process.env.SESSION_SECRET || 'dev-secret-ganti-di-produksi';
const sign = (v: string) => createHmac('sha256', secret()).update(v).digest('hex');

export async function createSession(userId: number) {
  (await cookies()).set(COOKIE, `${userId}.${sign(String(userId))}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

// Mengembalikan pengguna yang sedang login, atau null kalau belum login.
// Role dibaca dari database pada SETIAP permintaan, jadi kalau Admin mencabut role Korma,
// efeknya langsung terasa tanpa perlu login ulang.
export async function getCurrentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;

  const [id, sig] = raw.split('.');
  if (!id || !sig) return null;

  // Periksa tanda tangan cookie supaya tidak bisa dipalsukan
  const expected = sign(id);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const userDb = await cariUserById(Number(id));
  if (userDb === null) {
    return null;
  }

  // Sengaja hanya mengambil field yang aman. passwordHash TIDAK boleh ikut keluar dari sini.
  return {
    id: userDb.id,
    nim: userDb.nim,
    nama: userDb.nama,
    role: userDb.role,
    angkatan: userDb.angkatan,
    kelasId: userDb.kelasId,
  };
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

// Dipanggil di setiap halaman DAN setiap server action. Menyembunyikan menu saja tidak cukup.
export async function requireRole(...roles: Role[]): Promise<User> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}
