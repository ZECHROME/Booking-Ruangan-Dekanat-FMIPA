// ATURAN BISNIS booking. Halaman dan action hanya memanggil fungsi di sini.
// Semua data sekarang berasal dari database MySQL (lihat lib/db/booking.ts), bukan data dummy lagi.
// Karena database bersifat asinkron, fungsi yang menyentuh database sekarang async: pemanggil wajib "await".
import { tanggalHariIni } from '@/lib/time';
import { detectRoomConflict } from '@/lib/services/conflict';
import { MAX_ALASAN } from '../../lib/constants';
import {
  ambilItemKorma, simpanBookingPengganti, ubahStatusKelas,
  type BookingInput, type HasilBooking, type KormaItem, type TargetStatus,
} from '@/lib/db/booking';
import type { User } from '@/types';

// Tipe lama tetap ada supaya komponen yang sudah mengimpornya (KormaClassList, dll.) tidak perlu diubah.
export type { KormaItem };
export type Result = HasilBooking;
export type BookInput = BookingInput;

const gagal = (message: string): Result => ({ ok: false, message });

// Kelas yang dipegang seorang Korma pada semester aktif (sekarang dibaca dari database, jadi async).
export { kelasMilikKorma } from '@/lib/db/korma';

// Daftar kelas yang dipegang Korma pada satu tanggal (jadwal kuliah + booking pengganti).
export async function getKormaItems(userId: number, tanggal: string = tanggalHariIni()): Promise<KormaItem[]> {
  return await ambilItemKorma(userId, tanggal);
}

// Konfirmasi Jalan: SHADOW_BOOKED -> CONFIRMED.
export async function konfirmasiKelas(
  user: User,
  target: TargetStatus,
  tanggal: string = tanggalHariIni(),
): Promise<Result> {
  return await ubahStatusKelas({ id: user.id, nama: user.nama }, target, tanggal, 'CONFIRMED', null);
}

// Lepas Slot: status apa pun (selain RELEASED) -> RELEASED, wajib ada alasan.
export async function lepasSlot(
  user: User,
  target: TargetStatus,
  alasan: string,
  tanggal: string = tanggalHariIni(),
): Promise<Result> {
  const alasanBersih = alasan.trim();
  if (alasanBersih === '') {
    return gagal('Alasan wajib dipilih');
  }
  if (alasanBersih.length > MAX_ALASAN) {
    return gagal(`Alasan maksimal ${MAX_ALASAN} karakter`);
  }
  return await ubahStatusKelas({ id: user.id, nama: user.nama }, target, tanggal, 'RELEASED', alasanBersih);
}

// Memeriksa FORMAT input booking. Mengembalikan teks error, atau null kalau valid.
// (Keberadaan ruangan dan bentrok diperiksa di dalam transaksi database, lib/db/booking.ts.)
export function validasiBooking(input: BookInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal)) {
    return 'Tanggal tidak valid';
  }

  // Tanggal harus benar-benar ada di kalender (2026-02-31 ditolak)
  const [tahun, bulan, hari] = input.tanggal.split('-').map(Number);
  const tanggalUji = new Date(Date.UTC(tahun, bulan - 1, hari));
  if (
    tanggalUji.getUTCFullYear() !== tahun
    || tanggalUji.getUTCMonth() !== bulan - 1
    || tanggalUji.getUTCDate() !== hari
  ) {
    return 'Tanggal tidak valid';
  }

  if (input.tanggal < tanggalHariIni()) {
    return 'Tanggal tidak boleh sebelum hari ini';
  }
  if (!Number.isInteger(input.startTime) || !Number.isInteger(input.endTime) || input.startTime < 0 || input.endTime > 24 * 60) {
    return 'Jam tidak valid';
  }
  if (!(input.startTime < input.endTime)) {
    return 'Jam selesai harus setelah jam mulai';
  }
  if (!input.reason.trim()) {
    return 'Alasan pemesanan wajib diisi';
  }
  if (input.reason.trim().length > MAX_ALASAN) {
    return `Alasan maksimal ${MAX_ALASAN} karakter`;
  }
  return null;
}

// Cek bentrok langsung saat form diisi (hanya informasi awal; pengaman sebenarnya di bookRuangPengganti).
export async function cekBentrokBooking(input: Omit<BookInput, 'reason'>) {
  return await detectRoomConflict(input);
}

// Format input diperiksa di sini, lalu penyimpanan + cek bentrok + kunci anti double-booking
// dilakukan di dalam transaksi database (lib/db/booking.ts).
export async function bookRuangPengganti(user: User, input: BookInput): Promise<Result> {
  const err = validasiBooking(input);
  if (err) {
    return gagal(err);
  }
  return await simpanBookingPengganti(
    { id: user.id, nama: user.nama },
    { ...input, reason: input.reason.trim() },
  );
}
