import { AuthShell } from '@/components/auth/AuthShell';
import { LoginForm } from '@/components/auth/LoginForm';

export default function LoginPage() {
  return (
    <AuthShell tagline="Masuk ke sistem booking ruang kuliah.">
      <LoginForm />
    </AuthShell>
  );
}
