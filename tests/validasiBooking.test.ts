import { describe, it, expect, vi, beforeAll } from 'vitest';
import { lepasSlot, bookRuangPengganti } from '@/lib/services/booking';
import { ubahStatusKelas, simpanBookingPengganti } from '@/lib/db/booking';

const pengguna = { id: 1, nama: 'Uji' } as never;
const target = {} as never;

// Modul yang menyentuh database di-mock supaya yang diuji murni logika validasi
vi.mock('@/lib/db/booking', () => ({
  ambilItemKorma: vi.fn(), simpanBookingPengganti: vi.fn(), ubahStatusKelas: vi.fn(),
}));
vi.mock('@/lib/db/korma', () => ({ kelasMilikKorma: vi.fn() }));
vi.mock('@/lib/services/conflict', () => ({ detectRoomConflict: vi.fn() }));

import { validasiBooking, type BookInput } from '@/lib/services/booking';
import { MAX_ALASAN } from '../lib/constants';

const dasar: BookInput = {
  roomId: 1, tanggal: '2026-12-01', startTime: 780, endTime: 880, reason: 'Kelas pengganti',
};
const uji = (ubah: Partial<BookInput>) => validasiBooking({ ...dasar, ...ubah });

beforeAll(() => { process.env.APP_TODAY = '2026-11-30'; });

describe('validasiBooking - basis path (V(G) = 8)', () => {
  it('P1 format tanggal salah',   () => expect(uji({ tanggal: '30-11-2026' })).toBe('Tanggal tidak valid'));
  it('P2 tanggal tidak ada',      () => expect(uji({ tanggal: '2026-02-31' })).toBe('Tanggal tidak valid'));
  it('P3 tanggal sudah lewat',    () => expect(uji({ tanggal: '2026-11-29' })).toBe('Tanggal tidak boleh sebelum hari ini'));
  it('P4 jam tidak valid',        () => expect(uji({ startTime: -1 })).toBe('Jam tidak valid'));
  it('P5 selesai <= mulai',       () => expect(uji({ startTime: 840, endTime: 780 })).toBe('Jam selesai harus setelah jam mulai'));
  it('P6 alasan kosong',          () => expect(uji({ reason: '   ' })).toBe('Alasan pemesanan wajib diisi'));
  it('P7 alasan terlalu panjang', () => expect(uji({ reason: 'x'.repeat(MAX_ALASAN + 1) })).toBe(`Alasan maksimal ${MAX_ALASAN} karakter`));
  it('P8 semua valid',            () => expect(uji({})).toBeNull());
});

describe('validasiBooking - condition coverage & batas', () => {
  it('bulan 13',            () => expect(uji({ tanggal: '2026-13-01' })).toBe('Tanggal tidak valid'));
  it('hari ini boleh',      () => expect(uji({ tanggal: '2026-11-30' })).toBeNull());
  it('end 1441',            () => expect(uji({ endTime: 1441 })).toBe('Jam tidak valid'));
  it('start pecahan',       () => expect(uji({ startTime: 1.5 })).toBe('Jam tidak valid'));
  it('start = end',         () => expect(uji({ startTime: 780, endTime: 780 })).toBe('Jam selesai harus setelah jam mulai'));
  it('batas 00:00-24:00',   () => expect(uji({ startTime: 0, endTime: 1440 })).toBeNull());
  it('alasan tepat MAX',    () => expect(uji({ reason: 'x'.repeat(MAX_ALASAN) })).toBeNull());
});

describe('validasiBooking - kasus tambahan', () => {
  it('end pecahan',            () => expect(uji({ endTime: 900.5 })).toBe('Jam tidak valid'));
  it('end negatif', () => expect(uji({ endTime: -1 })).toBe('Jam selesai harus setelah jam mulai'));
  it('start 1441',             () => expect(uji({ startTime: 1441, endTime: 1442 })).toBe('Jam tidak valid'));
  it('tanggal kosong',         () => expect(uji({ tanggal: '' })).toBe('Tanggal tidak valid'));
  it('tahun kabisat valid',    () => expect(uji({ tanggal: '2028-02-29' })).toBeNull());
  it('bukan kabisat ditolak',  () => expect(uji({ tanggal: '2027-02-29' })).toBe('Tanggal tidak valid'));
  it('alasan spasi + MAX',     () => expect(uji({ reason: '  ' + 'x'.repeat(MAX_ALASAN) + '  ' })).toBeNull());
});

describe('lepasSlot', () => {
  it('alasan kosong ditolak', async () => {
    expect(await lepasSlot(pengguna, target, '   ')).toEqual({ ok: false, message: 'Alasan wajib dipilih' });
  });
  it('alasan terlalu panjang ditolak', async () => {
    const hasil = await lepasSlot(pengguna, target, 'x'.repeat(MAX_ALASAN + 1));
    expect(hasil).toEqual({ ok: false, message: `Alasan maksimal ${MAX_ALASAN} karakter` });
  });
  it('alasan valid diteruskan ke database tanpa spasi tepi', async () => {
    vi.mocked(ubahStatusKelas).mockResolvedValue({ ok: true } as never);
    await lepasSlot(pengguna, target, '  sakit  ', '2026-12-01');
    expect(ubahStatusKelas).toHaveBeenCalledWith(
      { id: 1, nama: 'Uji' }, target, '2026-12-01', 'RELEASED', 'sakit',
    );
  });
});

describe('bookRuangPengganti', () => {
  it('input tidak valid ditolak dan tidak menyentuh database', async () => {
    const hasil = await bookRuangPengganti(pengguna, { ...dasar, tanggal: 'salah' });
    expect(hasil).toEqual({ ok: false, message: 'Tanggal tidak valid' });
    expect(simpanBookingPengganti).not.toHaveBeenCalled();
  });
  it('input valid diteruskan ke penyimpanan', async () => {
    vi.mocked(simpanBookingPengganti).mockResolvedValue({ ok: true } as never);
    await bookRuangPengganti(pengguna, dasar);
    expect(simpanBookingPengganti).toHaveBeenCalledTimes(1);
  });
});