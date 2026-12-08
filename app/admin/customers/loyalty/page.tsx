import {
  getLoyaltyStats,
  getLoyaltyTransactions,
  getLoyaltyTiers,
  getLoyaltyProgramConfigAction,
  searchLoyaltyMembers,
} from '@/lib/actions/loyalty';
import LoyaltyClient from './LoyaltyClient';

export const dynamic = 'force-dynamic';

export default async function LoyaltyPage() {
  const [stats, transactions, tiers, config, initialMembers] = await Promise.all([
    getLoyaltyStats(),
    getLoyaltyTransactions(1, 10),
    getLoyaltyTiers(),
    getLoyaltyProgramConfigAction(),
    searchLoyaltyMembers(''),
  ]);

  return (
    <LoyaltyClient
      initialStats={stats}
      initialTransactions={transactions.success ? transactions.transactions || [] : []}
      initialTotal={transactions.total || 0}
      tiers={tiers}
      earningRules={config.earningRules}
      redemptionRules={config.redemptionRules}
      initialDirectCheckoutConfig={config.directCheckoutRedemption}
      initialMembers={initialMembers}
    />
  );
}
