import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui-kit/StatusBadge';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { formatTanggalID, hitungStatusJam, NAMA_HARI, rentangJam, tanggalHariIniWITA, waktuSekarangWITA } from '@/lib/time';
import { cardCls } from '@/lib/ui';
import { prisma } from '@/lib/prisma';
import type { BookingStatus } from '@/types';

export default function DetailJadwalPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat detail jadwal...</p>}>
      <DetailJadwalContent params={params} />
    </Suspense>
  );
}

async function DetailJadwalContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('MAHASISWA');
  const { id } = await params;
  const scheduleId = Number(id);
  if (!Number.isInteger(scheduleId) || scheduleId < 1) {
    notFound();
  }

  const semester = await ambilSemesterAktif();
  if (semester === null || user.kelasId === null) {
    notFound();
  }

  const tanggal = tanggalHariIniWITA();
  const schedule = await prisma.schedule.findFirst({
    where: {
      id: scheduleId,
      semesterId: semester.id,
      kelasId: user.kelasId,
      angkatan: user.angkatan,
    },
    include: {
      course: true,
      room: true,
      dosen: true,
      kelas: true,
      bookings: { where: { tanggal: tanggal } },
    },
  });
  if (schedule === null) {
    notFound();
  }

  const [jam, menit] = waktuSekarangWITA().split(':').map(Number);
  const statusWaktu = hitungStatusJam(schedule.startTime, schedule.endTime, jam * 60 + menit);
  let labelKelas = 'MKU';
  if (schedule.kelas.tipe === 'REGULER') {
    labelKelas = 'Reguler';
  }
  let statusBooking: BookingStatus = 'SHADOW_BOOKED';
  if (schedule.bookings.length > 0) {
    statusBooking = schedule.bookings[0].status;
  }

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Detail jadwal"
        title={schedule.course.nama}
        description={`${NAMA_HARI[schedule.hari]} · ${rentangJam(schedule.startTime, schedule.endTime)}`}
      />
      <section className={`${cardCls} max-w-2xl p-6`}>
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-zinc-500">Tanggal</dt>
            <dd className="mt-1 text-sm text-zinc-200">{formatTanggalID(tanggal)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Status waktu</dt>
            <dd className="mt-1 text-sm text-zinc-200">{statusWaktu}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Kode mata kuliah</dt>
            <dd className="mt-1 text-sm text-zinc-200">{schedule.course.kode} · {schedule.course.sks} SKS</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Dosen</dt>
            <dd className="mt-1 text-sm text-zinc-200">{schedule.dosen.nama}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Kelas</dt>
            <dd className="mt-1 text-sm text-zinc-200">
              {labelKelas} {schedule.kelas.kode} · {schedule.angkatan}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Ruangan</dt>
            <dd className="mt-1 text-sm text-zinc-200">{schedule.room.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Status booking hari ini</dt>
            <dd className="mt-2">
              <StatusBadge status={statusBooking} />
            </dd>
          </div>
        </dl>
      </section>
    </AppShell>
  );
}
