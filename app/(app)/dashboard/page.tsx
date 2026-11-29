import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui-kit/StatusBadge';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { hariDariTanggal, hitungStatusJam, NAMA_HARI, rentangJam, tanggalHariIniWITA, waktuSekarangWITA } from '@/lib/time';
import { cardCls } from '@/lib/ui';
import { prisma } from '@/lib/prisma';
import type { BookingStatus } from '@/types';

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat dashboard...</p>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const user = await requireRole('MAHASISWA');
  const semester = await ambilSemesterAktif();
  const tanggal = tanggalHariIniWITA();
  const hari = hariDariTanggal(tanggal);
  const schedules = semester !== null && user.kelasId !== null
    ? await prisma.schedule.findMany({
      where: {
        semesterId: semester.id,
        kelasId: user.kelasId,
        angkatan: user.angkatan,
        hari: hari,
      },
      include: {
        course: true,
        room: true,
        dosen: true,
        bookings: { where: { tanggal: tanggal } },
      },
      orderBy: { startTime: 'asc' },
    })
    : [];

  const waktu = waktuSekarangWITA();
  const [jam, menit] = waktu.split(':').map(Number);
  const sekarang = jam * 60 + menit;

  const daftarJadwal: ReactNode[] = [];
  for (const schedule of schedules) {
    let statusBooking: BookingStatus = 'SHADOW_BOOKED';
    if (schedule.bookings.length > 0) {
      statusBooking = schedule.bookings[0].status;
    }

    daftarJadwal.push(
      <Link
        key={schedule.id}
        href={`/dashboard/jadwal/${schedule.id}`}
        className={`${cardCls} block p-5 transition-colors hover:border-zinc-600`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-zinc-500">{rentangJam(schedule.startTime, schedule.endTime)}</p>
            <h2 className="mt-1 font-medium text-zinc-100">{schedule.course.nama}</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {schedule.room.name} · {schedule.dosen.nama}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="text-xs text-zinc-400">
              {hitungStatusJam(schedule.startTime, schedule.endTime, sekarang)}
            </span>
            <StatusBadge status={statusBooking} />
          </div>
        </div>
      </Link>,
    );
  }

  let isiHalaman: ReactNode;
  if (semester === null) {
    isiHalaman = (
      <section className={`${cardCls} p-6 text-sm text-zinc-400`}>
        Belum ada semester aktif. Silakan hubungi admin.
      </section>
    );
  } else if (user.kelasId === null) {
    isiHalaman = (
      <section className={`${cardCls} p-6 text-sm text-zinc-400`}>
        Akun Anda belum terhubung ke kelas. Silakan hubungi admin.
      </section>
    );
  } else if (schedules.length === 0) {
    isiHalaman = (
      <section className={`${cardCls} p-6 text-sm text-zinc-400`}>
        Tidak ada jadwal kuliah untuk kelas Anda hari ini.
      </section>
    );
  } else {
    isiHalaman = <section className="space-y-3">{daftarJadwal}</section>;
  }

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Mahasiswa"
        title={`Halo, ${user.nama}`}
        description={`Jadwal kelas Anda hari ${NAMA_HARI[hari]}, ${tanggal}.`}
      />
      {isiHalaman}
    </AppShell>
  );
}
