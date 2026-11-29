// Hash password. Password asli TIDAK PERNAH disimpan di database.
import bcrypt from 'bcryptjs';

const PUTARAN = 10; // makin besar makin aman tapi makin lambat. 10 sudah cukup.

// Dipakai saat mendaftar / membuat akun. Hasilnya string panjang yang disimpan di kolom passwordHash.
export async function hashPassword(passwordAsli: string): Promise<string> {
  return await bcrypt.hash(passwordAsli, PUTARAN);
}

// Dipakai saat login. Mengembalikan true kalau password cocok dengan hash di database.
export async function cekPassword(passwordAsli: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(passwordAsli, hash);
}
