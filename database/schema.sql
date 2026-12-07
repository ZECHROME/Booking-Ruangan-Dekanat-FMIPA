-- =====================================================================
-- SKEMA DATABASE - Sistem Booking Ruang Dekanat FMIPA (MySQL / MariaDB)
--
-- CARA PAKAI DI phpMyAdmin (alternatif tanpa Prisma):
--   1. Buka http://localhost/phpmyadmin  ->  tab "Import"  ->  pilih file ini  ->  "Go".
--      (File ini membuat database "booking_fmipa" sendiri, tidak perlu membuatnya dulu.)
--   2. Isi data awal (13 ruangan, kelas, admin, dst.) tetap lewat:  npm run db:seed
--
-- CARA NORMAL (disarankan): jalankan  npm run db:setup  -> Prisma membuat tabel yang SAMA PERSIS
-- dengan file ini dan mengisi data awal. File ini hanya "cetakan" dari prisma/schema.prisma.
--
-- Kalau schema.prisma berubah, perbarui file ini dengan:  npm run db:sql
-- (Sumber kebenaran tetap prisma/schema.prisma. Jangan mengubah struktur tabel lewat phpMyAdmin.)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `booking_fmipa` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `booking_fmipa`;

-- ---------------------------------------------------------------------
-- semester
-- ---------------------------------------------------------------------
CREATE TABLE `semester` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(50) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `semester_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- kelas (Reguler A-G, MKU A-D)
-- ---------------------------------------------------------------------
CREATE TABLE `kelas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipe` ENUM('REGULER', 'MKU') NOT NULL,
    `kode` VARCHAR(5) NOT NULL,

    UNIQUE INDEX `kelas_tipe_kode_key`(`tipe`, `kode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- users (Mahasiswa, Korma, Admin). passwordHash = hasil bcrypt, BUKAN password asli.
-- ---------------------------------------------------------------------
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nim` VARCHAR(10) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `role` ENUM('MAHASISWA', 'KORMA', 'ADMIN') NOT NULL DEFAULT 'MAHASISWA',
    `angkatan` INTEGER NOT NULL,
    `kelasId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `gagalLoginCount` INTEGER NOT NULL DEFAULT 0,
    `terkunciSampai` DATETIME(3) NULL,

    UNIQUE INDEX `users_nim_key`(`nim`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- korma_assignments (satu Korma aktif per kelas per semester; aktifKey UNIQUE menjaganya)
-- ---------------------------------------------------------------------
CREATE TABLE `korma_assignments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `kelasId` INTEGER NOT NULL,
    `semesterId` INTEGER NOT NULL,
    `noHp` VARCHAR(15) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,
    `aktifKey` VARCHAR(30) NULL,

    UNIQUE INDEX `korma_assignments_aktifKey_key`(`aktifKey`),
    INDEX `korma_assignments_kelasId_semesterId_isActive_idx`(`kelasId`, `semesterId`, `isActive`),
    INDEX `korma_assignments_userId_isActive_idx`(`userId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- rooms (13 ruangan resmi). facilities = daftar teks dalam format JSON.
-- ---------------------------------------------------------------------
CREATE TABLE `rooms` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(50) NOT NULL,
    `floor` INTEGER NOT NULL,
    `capacity` INTEGER NOT NULL,
    `facilities` JSON NOT NULL,

    UNIQUE INDEX `rooms_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- courses, dosen
-- ---------------------------------------------------------------------
CREATE TABLE `courses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kode` VARCHAR(20) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    `sks` INTEGER NOT NULL,

    UNIQUE INDEX `courses_kode_key`(`kode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `dosen` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(100) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- schedules (jadwal kuliah mingguan). hari: 0 = Minggu ... 6 = Sabtu. Jam = menit sejak 00:00.
-- ---------------------------------------------------------------------
CREATE TABLE `schedules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `courseId` INTEGER NOT NULL,
    `kelasId` INTEGER NOT NULL,
    `roomId` INTEGER NOT NULL,
    `dosenId` INTEGER NOT NULL,
    `semesterId` INTEGER NOT NULL,
    `hari` INTEGER NOT NULL,
    `startTime` INTEGER NOT NULL,
    `endTime` INTEGER NOT NULL,
    `angkatan` INTEGER NOT NULL,

    INDEX `schedules_roomId_hari_idx`(`roomId`, `hari`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- course_offerings (mata kuliah yang ditawarkan ke satu kelas; scheduleId NULL = belum dijadwalkan)
-- ---------------------------------------------------------------------
CREATE TABLE `course_offerings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `courseId` INTEGER NOT NULL,
    `kelasId` INTEGER NOT NULL,
    `angkatan` INTEGER NOT NULL,
    `scheduleId` INTEGER NULL,

    UNIQUE INDEX `course_offerings_scheduleId_key`(`scheduleId`),
    UNIQUE INDEX `course_offerings_courseId_kelasId_angkatan_key`(`courseId`, `kelasId`, `angkatan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- bookings. scheduleId NULL = booking ruang pengganti; terisi = status satu jadwal pada satu tanggal.
-- ---------------------------------------------------------------------
CREATE TABLE `bookings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `scheduleId` INTEGER NULL,
    `roomId` INTEGER NOT NULL,
    `kelasId` INTEGER NOT NULL,
    `semesterId` INTEGER NOT NULL,
    `tanggal` VARCHAR(10) NOT NULL,
    `startTime` INTEGER NOT NULL,
    `endTime` INTEGER NOT NULL,
    `status` ENUM('SHADOW_BOOKED', 'CONFIRMED', 'BOOKED', 'RELEASED') NOT NULL,
    `reason` VARCHAR(255) NULL,
    `bookedBy` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bookings_roomId_tanggal_idx`(`roomId`, `tanggal`),
    UNIQUE INDEX `bookings_scheduleId_tanggal_key`(`scheduleId`, `tanggal`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- booking_history (setiap perpindahan status dicatat)
-- ---------------------------------------------------------------------
CREATE TABLE `booking_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bookingId` INTEGER NOT NULL,
    `fromStatus` ENUM('SHADOW_BOOKED', 'CONFIRMED', 'BOOKED', 'RELEASED') NULL,
    `toStatus` ENUM('SHADOW_BOOKED', 'CONFIRMED', 'BOOKED', 'RELEASED') NOT NULL,
    `actorId` INTEGER NOT NULL,
    `note` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- activity_logs ("Aktivitas Terbaru" di Overview Admin)
-- ---------------------------------------------------------------------
CREATE TABLE `activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `aksi` VARCHAR(50) NOT NULL,
    `detail` VARCHAR(255) NOT NULL,
    `entitas` VARCHAR(50) NULL,
    `entitasId` INTEGER NULL,
    `actorId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- RELASI (foreign key). Menghapus induk yang masih dipakai ditolak (RESTRICT); kolom opsional jadi NULL.
-- ---------------------------------------------------------------------
ALTER TABLE `users` ADD CONSTRAINT `users_kelasId_fkey` FOREIGN KEY (`kelasId`) REFERENCES `kelas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `korma_assignments` ADD CONSTRAINT `korma_assignments_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `korma_assignments` ADD CONSTRAINT `korma_assignments_kelasId_fkey` FOREIGN KEY (`kelasId`) REFERENCES `kelas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `korma_assignments` ADD CONSTRAINT `korma_assignments_semesterId_fkey` FOREIGN KEY (`semesterId`) REFERENCES `semester`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `schedules` ADD CONSTRAINT `schedules_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_kelasId_fkey` FOREIGN KEY (`kelasId`) REFERENCES `kelas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_dosenId_fkey` FOREIGN KEY (`dosenId`) REFERENCES `dosen`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_semesterId_fkey` FOREIGN KEY (`semesterId`) REFERENCES `semester`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `course_offerings` ADD CONSTRAINT `course_offerings_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `course_offerings` ADD CONSTRAINT `course_offerings_kelasId_fkey` FOREIGN KEY (`kelasId`) REFERENCES `kelas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `course_offerings` ADD CONSTRAINT `course_offerings_scheduleId_fkey` FOREIGN KEY (`scheduleId`) REFERENCES `schedules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `bookings` ADD CONSTRAINT `bookings_scheduleId_fkey` FOREIGN KEY (`scheduleId`) REFERENCES `schedules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_kelasId_fkey` FOREIGN KEY (`kelasId`) REFERENCES `kelas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_semesterId_fkey` FOREIGN KEY (`semesterId`) REFERENCES `semester`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_bookedBy_fkey` FOREIGN KEY (`bookedBy`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `booking_history` ADD CONSTRAINT `booking_history_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `booking_history` ADD CONSTRAINT `booking_history_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
