import { Suspense } from 'react';
import Link from 'next/link';
import { Search, Users, Layers, CheckCircle2, XCircle, Calendar } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireUser } from '@/lib/auth';
import { getCariRuanganData } from '@/lib/queries/agneta-queries';
import { formatTanggalID, tanggalHariIniWITA } from '@/lib/time';
import { btnPrimary, cardCls } from '@/lib/ui';

type SearchParams = Promise<{
  tanggal?: string;
  q?: string;
  lantai?: string;
  kapasitas?: string;
  fasilitas?: string;
}>;

export default function CariRuanganPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat pencarian ruangan...</p>}>
      <CariRuanganContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CariRuanganContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();

  const params = await searchParams;
  const hariIni = tanggalHariIniWITA();
  const tanggalDipilih = params.tanggal && params.tanggal !== '' ? params.tanggal : hariIni;
  const kataKunci = params.q || '';
  const lantaiDipilih = params.lantai !== undefined && params.lantai !== '' ? Number(params.lantai) : undefined;
  const kapasitasMin = params.kapasitas && params.kapasitas !== '' ? Number(params.kapasitas) : undefined;
  const fasilitasWajib = params.fasilitas && params.fasilitas !== '' ? [params.fasilitas] : undefined;

  // Ambil data ruangan beserta perhitungan rentang jam kosong dari database Prisma
  const daftarRuangan = await getCariRuanganData(tanggalDipilih, {
    kataKunci: kataKunci,
    daftarLantai: lantaiDipilih !== undefined ? [lantaiDipilih] : undefined,
    kapasitasMin: kapasitasMin,
    fasilitasWajib: fasilitasWajib,
  });

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Eksplorasi Ruang"
        title="Cari Ruangan"
        description={`Cek ketersediaan dan jam kosong ruangan Dekanat FMIPA pada ${formatTanggalID(tanggalDipilih)}.`}
        action={
          <Link href={`/schedule?tanggal=${tanggalDipilih}`} className={btnPrimary}>
            Lihat Timeline Jadwal
          </Link>
        }
      />

      {/* Panel Filter Pencarian */}
      <form method="GET" className={`${cardCls} mb-6 p-4 sm:p-5`}>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">Temukan ruang yang sesuai</h2>
          <p className="mt-1 text-xs text-zinc-500">Atur tanggal, kapasitas, lokasi, atau fasilitas ruang.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Filter Tanggal */}
          <div>
            <label htmlFor="cari-tanggal" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Tanggal
            </label>
            <input
              id="cari-tanggal"
              type="date"
              name="tanggal"
              defaultValue={tanggalDipilih}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            />
          </div>

          {/* Filter Nama Ruangan */}
          <div>
            <label htmlFor="cari-nama" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Nama Ruangan
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                id="cari-nama"
                type="text"
                name="q"
                placeholder="Contoh: FMIPA 2.1"
                defaultValue={kataKunci}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
              />
            </div>
          </div>

          {/* Filter Lantai */}
          <div>
            <label htmlFor="cari-lantai" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Lantai / Lokasi
            </label>
            <select
              id="cari-lantai"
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

          {/* Filter Kapasitas Minimum */}
          <div>
            <label htmlFor="cari-kapasitas" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Kapasitas Minimal
            </label>
            <input
              id="cari-kapasitas"
              type="number"
              name="kapasitas"
              min={1}
              placeholder="Contoh: 40"
              defaultValue={kapasitasMin || ''}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            />
          </div>

          {/* Filter Fasilitas */}
          <div>
            <label htmlFor="cari-fasilitas" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Fasilitas Wajib
            </label>
            <select
              id="cari-fasilitas"
              name="fasilitas"
              defaultValue={params.fasilitas || ''}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500"
            >
              <option value="">Semua Fasilitas</option>
              <option value="Proyektor">Proyektor</option>
              <option value="AC">AC</option>
              <option value="PC">Komputer / PC</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-zinc-800/80 pt-4 sm:flex-row sm:items-center">
          <p className="text-xs text-zinc-500">Tanggal dipilih: {formatTanggalID(tanggalDipilih)}</p>
          <div className="flex items-center justify-end gap-2">
            <Link
              href="/cari-ruangan"
              className="inline-flex min-h-10 items-center rounded-lg border border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
            >
              Reset Filter
            </Link>
            <button type="submit" className={`${btnPrimary} min-h-10`}>
              Cari Ruangan
            </button>
          </div>
        </div>
      </form>

      {/* Daftar Kartu Ruangan (RoomCards) */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-zinc-100">Hasil pencarian</h2>
        <p className="text-xs text-zinc-500">{daftarRuangan.length} ruangan ditemukan</p>
      </div>
      {daftarRuangan.length === 0 ? (
        <div className={`${cardCls} px-5 py-12 text-center`}>
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950">
            <Search aria-hidden="true" className="h-5 w-5 text-zinc-500" />
          </div>
          <h3 className="mt-3 text-sm font-medium text-zinc-200">Ruangan tidak ditemukan</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
            Coba kurangi filter kapasitas atau fasilitas untuk melihat lebih banyak pilihan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {daftarRuangan.map((ruang) => (
            <div
              key={ruang.id}
              className={`${cardCls} flex flex-col justify-between p-5 transition-colors hover:border-zinc-700 hover:bg-zinc-900`}
            >
              <div>
                {/* Header Kartu: Nama Ruangan & Status Kosong/Penuh */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-100">
                      {ruang.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400">
                      <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                      {ruang.floor === 0 ? 'Lab Komputer' : `Lantai ${ruang.floor}`}
                      <span className="mx-1">·</span>
                      <Users aria-hidden="true" className="h-3.5 w-3.5" />
                      {ruang.capacity} kursi
                    </p>
                  </div>

                  {ruang.isKosong ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                      Tersedia
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-400">
                      <XCircle aria-hidden="true" className="h-3 w-3" />
                      Terisi penuh
                    </span>
                  )}
                </div>

                {/* Daftar Fasilitas */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {ruang.facilities.length > 0 ? (
                    ruang.facilities.map((fas) => (
                      <span
                        key={fas}
                        className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-xs text-zinc-300"
                      >
                        {fas}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-500">Standar ruang kelas</span>
                  )}
                </div>
              </div>

              {/* Footer Kartu: Informasi Rentang Jam Kosong */}
              <div className="mt-5 border-t border-zinc-800/80 pt-3">
                <div className="flex items-start gap-2 text-xs">
                  <Calendar aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span
                    className={
                      ruang.isKosong ? 'font-medium text-emerald-300' : 'text-zinc-500'
                    }
                  >
                    {ruang.teksTersedia}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
