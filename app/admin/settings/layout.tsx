import { redirect } from 'next/navigation';
import { OWNER_ADMIN_ROLES, requireAdminRole } from '@/lib/supabase/admin-auth';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export default async function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAdminRole(OWNER_ADMIN_ROLES);
  if (!auth.authorized) {
    redirect('/admin?forbidden=1');
  }
  return <>{children}</>;
}
