import { redirect } from 'next/navigation';
import { getAdminActionCenterData } from '@/lib/actions/admin-action-center';
import { ActionCenterClient } from './ActionCenterClient';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export default async function AdminActionsPage() {
  const data = await getAdminActionCenterData();
  if (!data) {
    redirect('/admin/login?redirect=/admin/actions');
  }

  return <ActionCenterClient initialData={data} />;
}
