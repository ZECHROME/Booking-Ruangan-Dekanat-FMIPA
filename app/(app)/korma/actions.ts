'use server';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { tanggalHariIniWITA } from '@/lib/time';
import {
  bookRuangPengganti, cekBentrokBooking, konfirmasiKelas, lepasSlot, type BookInput, type Result,
} from '@/lib/services/booking';
import type { ConflictResult } from '@/types';

type Target = { scheduleId?: number; bookingId?: number };

export async function konfirmasiJalanAction(t: Target): Promise<Result> {
  const user = await requireRole('KORMA');
  const r = await konfirmasiKelas(user, t, tanggalHariIniWITA());
  if (r.ok) revalidatePath('/', 'layout');
  return r;
}

export async function lepasSlotAction(t: Target, alasan: string): Promise<Result> {
  const user = await requireRole('KORMA');
  const r = await lepasSlot(user, t, alasan, tanggalHariIniWITA());
  if (r.ok) revalidatePath('/', 'layout');
  return r;
}

// Cek bentrok langsung saat mengisi form. Hanya informasi awal; pengaman sebenarnya ada di bookAction.
export async function cekBentrokAction(i: Omit<BookInput, 'reason'>): Promise<ConflictResult> {
  await requireRole('KORMA');
  return cekBentrokBooking(i);
}

// Booking ruang pengganti sekarang async karena menyimpan ke database (dengan transaksi).
export async function bookAction(i: BookInput): Promise<Result> {
  const user = await requireRole('KORMA');
  const r = await bookRuangPengganti(user, i);
  if (r.ok) revalidatePath('/', 'layout');
  return r;
}
