import { Suspense } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Building2, ClipboardList, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireRole } from '@/lib/auth';
import { getAdminOverviewData } from '@/lib/queries/agneta-queries';
import { formatTanggalID, tanggalHariIniWITA } from '@/lib/time';
import { cardCls } from '@/lib/ui';

const LABEL_AKTIVITAS: Record<string, string> = {
  AKUN_DIDAFTARKAN: 'Akun baru didaftarkan',
  BOOKING_PENGGANTI: 'Booking ruang pengganti',
  JADWAL_DIPERBARUI: 'Jadwal diperbarui',
  KORMA_DICABUT: 'Penugasan Korma dicabut',
  KORMA_DITETAPKAN: 'Korma ditetapkan',
  KORMA_DIUBAH: 'Data Korma diperbarui',
  RUANGAN_DIHAPUS: 'Ruangan dihapus',
};

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat dashboard admin...</p>}>
      <AdminDashboard />
    </Suspense>
  );
}

async function AdminDashboard() {
  await requireRole('ADMIN');
  const tanggal = tanggalHariIniWITA();
  const data = await getAdminOverviewData(tanggal);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Ringkasan Admin"
        description={`Pantau aktivitas dan penggunaan ruang — ${formatTanggalID(tanggal)}.`}
      />

      <section aria-label="Statistik hari ini" className="mb-8 grid gap-4 sm:grid-cols-2">
        <Link href={`/schedule?tanggal=${tanggal}`} className={`${cardCls} group flex items-center justify-between p-5 transition-colors hover:border-zinc-600 hover:bg-zinc-900`}>
          <div>
            <p className="text-sm text-zinc-400">Ruangan terpakai hari ini</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">{data.ruanganTerpakaiHariIni}</p>
            <p className="mt-1 text-xs text-zinc-500">Lihat rincian pada timeline</p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 transition-colors group-hover:border-zinc-700">
            <Building2 aria-hidden="true" className="h-5 w-5" />
          </span>
        </Link>

        <Link href="/admin/korma" className={`${cardCls} group flex items-center justify-between p-5 transition-colors hover:border-zinc-600 hover:bg-zinc-900`}>
          <div>
            <p className="text-sm text-zinc-400">Korma aktif</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">{data.kormaAktif}</p>
            <p className="mt-1 text-xs text-zinc-500">Kelola penugasan per kelas</p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 transition-colors group-hover:border-zinc-700">
            <Users aria-hidden="true" className="h-5 w-5" />
          </span>
        </Link>
      </section>

      <section className="mb-8">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-zinc-100">Menu pengelolaan</h2>
          <p className="mt-1 text-xs text-zinc-500">Pilih data yang ingin Anda kelola.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Link href="/admin/ruangan" className={`${cardCls} group flex items-start gap-4 p-5 transition-colors hover:border-zinc-600 hover:bg-zinc-900`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
              <Building2 aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 font-medium text-zinc-100">Master Ruangan <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-zinc-500 transition-colors group-hover:text-zinc-200" /></span>
              <span className="mt-1 block text-sm text-zinc-500">Kelola ruang dan fasilitasnya.</span>
            </span>
          </Link>
          <Link href="/admin/korma" className={`${cardCls} group flex items-start gap-4 p-5 transition-colors hover:border-zinc-600 hover:bg-zinc-900`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
              <Users aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 font-medium text-zinc-100">Master Korma <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-zinc-500 transition-colors group-hover:text-zinc-200" /></span>
              <span className="mt-1 block text-sm text-zinc-500">Kelola penugasan Korma untuk kelas.</span>
            </span>
          </Link>
          <Link href="/admin/jadwal" className={`${cardCls} group flex items-start gap-4 p-5 transition-colors hover:border-zinc-600 hover:bg-zinc-900`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
              <ClipboardList aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 font-medium text-zinc-100">Master Jadwal <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-zinc-500 transition-colors group-hover:text-zinc-200" /></span>
              <span className="mt-1 block text-sm text-zinc-500">Kelola jadwal perkuliahan.</span>
            </span>
          </Link>
        </div>
      </section>

      <section aria-labelledby="aktivitas-terbaru-title">
        <div className="mb-3 flex items-center gap-2">
          <Activity aria-hidden="true" className="h-4 w-4 text-zinc-500" />
          <div>
            <h2 id="aktivitas-terbaru-title" className="text-sm font-semibold text-zinc-100">Aktivitas terbaru</h2>
            <p className="mt-1 text-xs text-zinc-500">10 perubahan terakhir pada sistem.</p>
          </div>
        </div>
        <div className={`${cardCls} divide-y divide-zinc-800/70`}>
          {data.aktivitasTerbaru.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">Belum ada aktivitas yang tercatat.</p>
          ) : (
            data.aktivitasTerbaru.map((aktivitas) => (
              <article key={aktivitas.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-200">
                    {LABEL_AKTIVITAS[aktivitas.aksi] ?? aktivitas.aksi.replace(/_/g, ' ')}
                  </p>
                  <p className="mt-1 break-words text-sm text-zinc-400">{aktivitas.detail}</p>
                  <p className="mt-2 text-xs text-zinc-500">
                    Oleh {aktivitas.actor?.nama ?? 'Sistem'}
                    {aktivitas.actor?.role ? ` · ${aktivitas.actor.role}` : ''}
                  </p>
                </div>
                <time dateTime={aktivitas.createdAt.toISOString()} className="shrink-0 text-xs text-zinc-500">
                  {new Intl.DateTimeFormat('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Asia/Makassar',
                  }).format(aktivitas.createdAt)} WITA
                </time>
              </article>
            ))
          )}
        </div>
      </section>
    </>
  );
}
