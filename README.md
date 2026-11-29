# Booking Ruangan Dekanat FMIPA

Sistem booking ruang kuliah Dekanat FMIPA menggunakan Next.js, TypeScript, Prisma, dan MySQL.

## Cara Menjalankan

Pastikan Node.js dan MySQL sudah terpasang, lalu ikuti langkah berikut:

1. Buat database MySQL kosong bernama `booking_fmipa`.
2. Buat akun MySQL khusus aplikasi (misalnya `booking_app`) dan beri akses ke database `booking_fmipa`. Hindari memakai akun `root` untuk aplikasi.
3. Buat file `.env` di folder proyek dan sesuaikan nilainya:

   ```env
   DATABASE_URL="mysql://booking_app:password-anda@localhost:3306/booking_fmipa"
   SESSION_SECRET="ganti-dengan-kunci-rahasia-yang-panjang"
   SEED_ADMIN_PASSWORD="password-admin-untuk-seed"
   ```

   Ganti `password-anda` dengan password akun MySQL tersebut. Jangan membagikan atau mengunggah file `.env`.
4. Pasang dependensi:

   ```bash
   npm install
   ```
5. Buat tabel database dan isi data awal:

   ```bash
   npm run db:push
   npm run db:seed
   ```
6. Jalankan aplikasi:

   ```bash
   npm run dev
   ```

Buka `http://localhost:3000`. Perintah `npm run db:reset` menghapus seluruh data, lalu membuat ulang tabel dan data awal. Gunakan hanya pada database pengembangan.

## Akun seed

Seed membuat akun admin dengan NIM `0000000000` dan password yang diatur lewat `SEED_ADMIN_PASSWORD` (default pengembangan: `password123`). Seed juga membuat akun contoh mahasiswa dengan password `password123`. Ganti password dan data contoh sebelum aplikasi digunakan sungguhan.

## Pengujian

Jalankan pengujian otomatis untuk validasi pendaftaran dan fungsi waktu:

```bash
npm test
```

Pemeriksaan manual berikut memerlukan aplikasi dan database yang sudah dijalankan:

| Halaman | Langkah | Hasil yang diharapkan |
| --- | --- | --- |
| Landing | Buka `/` sebelum dan sesudah login | Tautan masuk/daftar tampil saat belum login; pengguna login melihat tautan dashboard sesuai role |
| Daftar | Kirim form kosong, NIM bukan 10 digit, password pendek/tidak cocok, lalu data valid | Pesan validasi tampil; data valid membuat akun mahasiswa dan membuka dashboard |
| Login | Coba NIM yang tidak terdaftar, password salah, lalu kredensial valid | Pesan kesalahan sesuai kondisi; login valid membuka dashboard berdasarkan role |
| Dashboard mahasiswa | Login sebagai mahasiswa yang memiliki kelas dan jadwal hari ini | Jadwal tampil bersama mata kuliah, jam, ruangan, dosen, serta tautan detail; jika tidak ada jadwal, tampil pesan kosong |
| Detail jadwal | Buka detail dari dashboard, lalu coba ID jadwal kelas lain atau ID tidak valid | Detail jadwal kelas sendiri tampil; jadwal yang tidak berhak dilihat menampilkan halaman tidak ditemukan |

Pengujian halaman memerlukan database yang sudah diisi dengan data awal. Pengujian otomatis tidak memerlukan koneksi database.
