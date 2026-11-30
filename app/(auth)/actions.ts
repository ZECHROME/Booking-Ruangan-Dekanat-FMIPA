'use server';
import { redirect } from 'next/navigation';
import { createSession } from '@/lib/auth';
import { ROLE_HOME } from '@/lib/constants'; 
import { ambilAngkatanTerbaru } from '@/lib/db/semester';
import { prisma } from '@/lib/prisma';
import { cekPassword } from '@/lib/password';
import {
  buatMahasiswa, catatLoginGagal, cariUserByNim, resetLoginGagal, sisaMenitTerkunci,
} from '@/lib/db/user';
import { angkatanDariNim, daftarSchema } from '@/lib/validators/auth';

export type AuthState = { errors?: Record<string, string>; values?: Record<string, string> };

export async function loginAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const nim = String(fd.get('nim') ?? '').trim();
  const password = String(fd.get('password') ?? '');
  const values = { nim };

  if (!nim) return { values, errors: { nim: 'NIM wajib diisi' } };
  if (!password) return { values, errors: { password: 'Password wajib diisi' } };

  // 1. Cari NIM di database
  const user = await cariUserByNim(nim);
  if (user === null) {
    return { values, errors: { nim: 'NIM tidak ditemukan' } };
  }

  // 2. Akun sedang terkunci? (5 kali gagal berturut-turut)
  const sisaMenit = sisaMenitTerkunci(user);
  if (sisaMenit > 0) {
    return { values, errors: { password: `Terlalu banyak percobaan. Coba lagi dalam ${sisaMenit} menit` } };
  }

  // 3. Cocokkan password dengan hash
  const cocok = await cekPassword(password, user.passwordHash);
  if (cocok === false) {
    await catatLoginGagal(user.id);
    return { values, errors: { password: 'Password salah' } };
  }

  // 4. Berhasil
  await resetLoginGagal(user.id);
  await createSession(user.id);
  redirect(ROLE_HOME[user.role]);
}

export async function daftarAction(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const values = {
    nama: String(fd.get('nama') ?? ''),
    nim: String(fd.get('nim') ?? ''),
    kelasId: String(fd.get('kelasId') ?? ''),
  };
  const parsed = daftarSchema.safeParse({ ...values, password: fd.get('password'), konfirmasi: fd.get('konfirmasi') });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0]);
      if (!errors[k]) errors[k] = i.message;
    }
    return { values, errors };
  }

  const d = parsed.data;
  const angkatan = angkatanDariNim(d.nim);
  const angkatanTerbaru = await ambilAngkatanTerbaru();
  if (angkatan > angkatanTerbaru) return { values, errors: { nim: 'Angkatan pada NIM tidak valid' } };

  const sudahAda = await cariUserByNim(d.nim);
  if (sudahAda !== null) return { values, errors: { nim: 'NIM sudah terdaftar' } };

  const kelas = await prisma.kelas.findUnique({ where: { id: d.kelasId } });
  if (kelas === null) return { values, errors: { kelasId: 'Kelas tidak ditemukan' } };
  if (kelas.tipe === 'MKU' && angkatan !== angkatanTerbaru) {
    return { values, errors: { kelasId: 'Kelas MKU hanya untuk angkatan terbaru' } };
  }

  // Password di-hash di dalam buatMahasiswa. Hasilnya null kalau NIM ternyata baru saja didaftarkan orang lain.
  const user = await buatMahasiswa({
    nim: d.nim, nama: d.nama, angkatan, kelasId: kelas.id, password: d.password,
  });
  if (user === null) return { values, errors: { nim: 'NIM sudah terdaftar' } };

  await createSession(user.id);
  redirect(ROLE_HOME.MAHASISWA);
}
