import { getCoupons, getCouponAssignableCustomers } from '@/lib/actions/admin-dashboard';
import CouponsClient from './CouponsClient';

export const dynamic = 'force-dynamic';

export default async function CouponsPage() {
  const [coupons, customers] = await Promise.all([
    getCoupons(),
    getCouponAssignableCustomers(),
  ]);
  return <CouponsClient initialCoupons={coupons} customers={customers} />;
}
