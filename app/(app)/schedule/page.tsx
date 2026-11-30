import { Suspense } from 'react';
import Link from 'next/link';
import { Clock, MapPin, User, Phone, Info, CheckCircle2, AlertCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireUser } from '@/lib/auth';
import { getTimelineData } from '@/lib/queries/agneta-queries';
import { formatTanggalID, tanggalHariIniWITA } from '@/lib/time';
import { btnPrimary, cardCls } from '@/lib/ui';

type SearchParams = Promise<{
  tanggal?: string;
  lantai?: string;
  kelas?: string;
  angkatan?: string;
  detail?: string;
}>;

const STATUS_LABEL: Record<string, string> = {
  SHADOW_BOOKED: 'Jadwal rutin',
  CONFIRMED: 'Terkonfirmasi',
  BOOKED: 'Dibooking',
  RELEASED: 'Dilepas',
};

export default function ScheduleTimelinePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat timeline jadwal...</p>}>
      <ScheduleTimelineContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ScheduleTimelineContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();

  const params = await searchParams;
  const hariIni = tanggalHariIniWITA();
  const tanggalDipilih = params.tanggal && params.tanggal !== '' ? params.tanggal : hariIni;
  const lantaiDipilih = params.lantai !== undefined && params.lantai !== '' ? Number(params.lantai) : undefined;
  const kelasDipilih = params.kelas || '';
  const angkatanDipilih = params.angkatan && params.angkatan !== '' ? Number(params.angkatan) : undefined;
  const detailIdDipilih = params.detail || '';

  // Ambil daftar ruangan & blok jadwal aktif pada tanggal tersebut dari Prisma
  const { ruangan, jadwalTimeline } = await getTimelineData(tanggalDipilih, {
    lantai: lantaiDipilih !== undefined ? [lantaiDipilih] : undefined,
    kelasKode: kelasDipilih !== '' ? kelasDipilih : undefined,
    angkatan: angkatanDipilih,
  });

  // Cari blok jadwal yang sedang diklik untuk ditampilkan di Panel Booking Detail
  let blokDetail = null;
  if (detailIdDipilih !== '') {
    for (let i = 0; i < jadwalTimeline.length; i++) {
      if (jadwalTimeline[i].id === detailIdDipilih) {
        blokDetail = jadwalTimeline[i];
        break;
      }
    }
  }

  // Saring daftar baris ruangan jika filter lantai aktif
  const ruanganDitampilkan =
    lantaiDipilih !== undefined
      ? ruangan.filter((r) => r.floor === lantaiDipilih)
      : ruangan;

  // Slot jam header timeline (07:00 - 17:00)
  const daftarJam = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Jadwal & Okupansi"
        title="Timeline Jadwal"
        description={`Pemakaian ruang kelas Dekanat FMIPA pada ${formatTanggalID(tanggalDipilih)}.`}
        action={
          <Link href={`/cari-ruangan?tanggal=${tanggalDipilih}`} className={btnPrimary}>
            Cari Ruangan Kosong
          </Link>
        }
      />

      {/* Bar Filter Timeline */}
      <form method="GET" className={`${cardCls} mb-6 p-4 sm:p-5`}>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">Filter jadwal</h2>
          <p className="mt-1 text-xs text-zinc-500">Pilih tanggal dan ruang lingkup jadwal yang ingin dilihat.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="timeline-tanggal" className="mb-1.5 block text-xs font-medium text-zinc-400">Tanggal</label>
            <input
              id="timeline-tanggal"
              type="date"
              name="tanggal"
              defaultValue={tanggalDipilih}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            />
          </div>

          <div>
            <label htmlFor="timeline-lantai" className="mb-1.5 block text-xs font-medium text-zinc-400">Lantai</label>
            <select
              id="timeline-lantai"
              name="lantai"
              defaultValue={lantaiDipilih !== undefined ? String(lantaiDipilih) : ''}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            >
              <option value="">Semua Lantai</option>
              <option value="1">Lantai 1</option>
              <option value="2">Lantai 2</option>
              <option value="3">Lantai 3</option>
              <option value="0">Lab Komputer</option>
            </select>
          </div>

          <div>
            <label htmlFor="timeline-kelas" className="mb-1.5 block text-xs font-medium text-zinc-400">Kelas</label>
            <select
              id="timeline-kelas"
              name="kelas"
              defaultValue={kelasDipilih}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            >
              <option value="">Semua Kelas</option>
              <option value="A">Kelas A</option>
              <option value="B">Kelas B</option>
              <option value="C">Kelas C</option>
              <option value="D">Kelas D</option>
              <option value="E">Kelas E</option>
              <option value="F">Kelas F</option>
              <option value="G">Kelas G</option>
            </select>
          </div>

          <div>
            <label htmlFor="timeline-angkatan" className="mb-1.5 block text-xs font-medium text-zinc-400">Angkatan</label>
            <input
              id="timeline-angkatan"
              type="number"
              name="angkatan"
              min={2000}
              max={2100}
              placeholder="Contoh: 2024"
              defaultValue={angkatanDipilih || ''}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <Link href={`/schedule?tanggal=${hariIni}`} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100">
              Reset
            </Link>
            <button type="submit" className={`${btnPrimary} min-h-10 flex-1 justify-center`}>
              Terapkan filter
            </button>
          </div>
        </div>
      </form>

      {/* Legenda Status */}
      <div className={`${cardCls} mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-xs text-zinc-400`}>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-amber-500/80" />
          Jadwal rutin
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" />
          Booking terkonfirmasi
        </span>
        <span className="text-zinc-500">Pilih blok untuk melihat detail jadwal dan Korma.</span>
      </div>

      {/* Layout Utama: Grid Timeline + Panel Detail Booking */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tabel Timeline Ruangan */}
        <section aria-label="Timeline pemakaian ruangan" className={`${cardCls} overflow-hidden lg:col-span-2`}>
          <div className="overflow-x-auto p-4 sm:p-5">
            <div className="min-w-[760px]">
              {/* Header Jam */}
              <div className="grid grid-cols-12 border-b border-zinc-800 pb-3 text-xs font-medium text-zinc-500">
                <div className="col-span-3 pr-2">Ruangan <span className="font-normal">({ruanganDitampilkan.length})</span></div>
                <div className="col-span-9 flex justify-between px-1 font-mono text-[11px]" aria-label="Jam operasional 07 sampai 17">
                  {daftarJam.map((jam) => (
                    <span key={jam}>{jam}</span>
                  ))}
                </div>
              </div>

              {/* Baris Per Ruangan */}
              {ruanganDitampilkan.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-500">
                  Belum ada ruangan yang dapat ditampilkan. Periksa kembali filter lantai atau hubungi admin.
                </p>
              ) : (
                <>
                  {jadwalTimeline.length === 0 && (
                    <p className="border-b border-zinc-800/70 px-2 py-4 text-xs text-zinc-500">
                      Tidak ada jadwal aktif pada tanggal dan filter yang dipilih.
                    </p>
                  )}
                  <div className="divide-y divide-zinc-800/70">
                    {ruanganDitampilkan.map((ruang) => {
                      const blokRuangIni = jadwalTimeline.filter(
                        (b) => b.roomId === ruang.id
                      );

                      return (
                        <div key={ruang.id} className="grid grid-cols-12 items-center gap-y-2 py-3">
                          <div className="col-span-3 pr-2">
                            <p className="text-sm font-medium text-zinc-200">{ruang.name}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-500">
                              {ruang.floor === 0 ? 'Lab Komputer' : `Lantai ${ruang.floor}`} · {ruang.capacity} kursi
                            </p>
                          </div>

                          {/* Jalur Timeline 07:00 (420) - 17:00 (1020) = total 600 menit */}
                          <div className="relative col-span-9 h-12 rounded-lg border border-zinc-800/70 bg-zinc-950/60">
                            {blokRuangIni.map((blok) => {
                              const mulai = Math.max(420, blok.startTime);
                              const selesai = Math.min(1020, blok.endTime);
                              const persenKiri = ((mulai - 420) / 600) * 100;
                              const persenLebar = Math.max(8, ((selesai - mulai) / 600) * 100);

                              const isConfirmed =
                                blok.status === 'CONFIRMED' || blok.status === 'BOOKED';
                              const sedangDipilih = blok.id === detailIdDipilih;

                              const queryLink = `?tanggal=${tanggalDipilih}${
                                lantaiDipilih !== undefined ? `&lantai=${lantaiDipilih}` : ''
                              }${kelasDipilih ? `&kelas=${kelasDipilih}` : ''}${
                                angkatanDipilih ? `&angkatan=${angkatanDipilih}` : ''
                              }&detail=${blok.id}`;

                              return (
                                <Link
                                  key={blok.id}
                                  href={queryLink}
                                  style={{
                                    left: `${persenKiri}%`,
                                    width: `${persenLebar}%`,
                                  }}
                                  title={`${blok.mataKuliah} (${blok.jamMulaiTeks}-${blok.jamSelesaiTeks})`}
                                  className={`absolute top-1 bottom-1 flex flex-col justify-center overflow-hidden rounded-md border px-2 text-left transition-all ${
                                    isConfirmed
                                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                      : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                  } ${sedangDipilih ? 'ring-2 ring-zinc-100' : ''}`}
                                >
                                  <span className="truncate text-[11px] font-semibold">
                                    {blok.mataKuliah}
                                  </span>
                                  <span className="truncate font-mono text-[10px] opacity-80">
                                    {blok.kelasTipe} {blok.kelasKode} · {blok.jamMulaiTeks}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Panel Booking Detail */}
        <aside aria-label="Detail jadwal terpilih" className={`${cardCls} h-fit p-5`}>
          <div className="mb-4 flex items-center gap-2 border-b border-zinc-800 pb-3">
            <Info className="h-4 w-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Detail Jadwal</h2>
          </div>

          {blokDetail === null ? (
            <p className="py-10 text-center text-xs leading-relaxed text-zinc-500">
              Pilih salah satu blok jadwal untuk melihat mata kuliah, status, dan kontak Korma.
            </p>
          ) : (
            <div className="space-y-4 text-sm">
              <div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    blokDetail.status === 'CONFIRMED' || blokDetail.status === 'BOOKED'
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border border-amber-500/30 bg-amber-500/10 text-amber-400'
                  }`}
                >
                  {blokDetail.status === 'CONFIRMED' || blokDetail.status === 'BOOKED' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertCircle className="h-3 w-3" />
                  )}
                  {STATUS_LABEL[blokDetail.status] ?? blokDetail.status}
                </span>
                <h3 className="mt-2 text-base font-semibold text-zinc-100">
                  {blokDetail.mataKuliah}
                </h3>
                <p className="text-xs text-zinc-400">
                  Kelas {blokDetail.kelasTipe} {blokDetail.kelasKode}
                  {blokDetail.angkatan ? ` · Angkatan ${blokDetail.angkatan}` : ''}
                </p>
              </div>

              <div className="space-y-2.5 border-t border-zinc-800/80 pt-3 text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-zinc-500" />
                  <span>{blokDetail.namaRuangan}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-zinc-500" />
                  <span>
                    {blokDetail.jamMulaiTeks} – {blokDetail.jamSelesaiTeks} WITA
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-zinc-500" />
                  <span>Korma: {blokDetail.detailKorma.nama}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-zinc-500" />
                  <span>No. HP: {blokDetail.detailKorma.noHp}</span>
                </div>
              </div>

              {blokDetail.detailKorma.alasan !== '-' && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs">
                  <p className="font-medium text-zinc-400">Keterangan / Alasan:</p>
                  <p className="mt-1 text-zinc-200">{blokDetail.detailKorma.alasan}</p>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </AppShell>
  );
}