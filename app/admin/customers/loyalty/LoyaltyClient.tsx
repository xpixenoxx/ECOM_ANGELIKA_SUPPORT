'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableFooter } from '@/components/ui/Table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/utils/cn';
import {
  Users,
  Award,
  TrendingUp,
  TrendingDown,
  ArrowUp,
  ArrowDown,
  Search,
  Filter,
  Plus,
  Edit,
  Trash2,
  Download,
  Eye,
  User,
  Coins,
  Gift,
  Percent,
  Truck,
  History,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import type { LoyaltyMemberOption } from '@/lib/actions/loyalty';
import {
  DEFAULT_DIRECT_CHECKOUT_REDEMPTION,
  type DirectCheckoutRedemptionConfig,
  type LoyaltyStats,
  type LoyaltyTransaction,
  type LoyaltyTier,
  type LoyaltyEarningRule,
  type LoyaltyRedemptionRule,
  type LoyaltyTransactionType,
} from '@/lib/actions/loyalty-types';

interface LoyaltyClientProps {
  initialStats: LoyaltyStats;
  initialTransactions: LoyaltyTransaction[];
  initialTotal: number;
  tiers: LoyaltyTier[];
  earningRules: LoyaltyEarningRule[];
  redemptionRules: LoyaltyRedemptionRule[];
  initialDirectCheckoutConfig?: DirectCheckoutRedemptionConfig;
  initialMembers?: LoyaltyMemberOption[];
}

const TRANSACTION_TYPE_LABELS: Record<LoyaltyTransactionType, string> = {
  earn_purchase: 'Purchase',
  earn_signup: 'Signup Bonus',
  earn_review: 'Review',
  earn_referral: 'Referral',
  earn_birthday: 'Birthday',
  earn_social: 'Social Share',
  earn_manual: 'Manual Add',
  redeem_discount: 'Discount Redeemed',
  redeem_shipping: 'Free Shipping',
  redeem_gift: 'Gift Redeemed',
  expire: 'Expired',
  adjust: 'Adjustment',
};

const TRANSACTION_TYPE_COLORS: Record<LoyaltyTransactionType, string> = {
  earn_purchase: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  earn_signup: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
  earn_review: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
  earn_referral: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
  earn_birthday: 'bg-[var(--color-purple-bg)] text-[var(--color-purple)]',
  earn_social: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
  earn_manual: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  redeem_discount: 'bg-[var(--color-error-bg)] text-[var(--color-error)]',
  redeem_shipping: 'bg-[var(--color-error-bg)] text-[var(--color-error)]',
  redeem_gift: 'bg-[var(--color-error-bg)] text-[var(--color-error)]',
  expire: 'bg-[var(--color-slate-bg)] text-[var(--color-slate)]',
  adjust: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
};

const TRANSACTION_TYPES: { value: LoyaltyTransactionType; label: string }[] = [
  { value: 'earn_purchase', label: 'Earn - Purchase' },
  { value: 'earn_signup', label: 'Earn - Signup Bonus' },
  { value: 'earn_review', label: 'Earn - Review' },
  { value: 'earn_referral', label: 'Earn - Referral' },
  { value: 'earn_birthday', label: 'Earn - Birthday' },
  { value: 'earn_social', label: 'Earn - Social Share' },
  { value: 'earn_manual', label: 'Earn - Manual Add' },
  { value: 'redeem_discount', label: 'Redeem - Discount' },
  { value: 'redeem_shipping', label: 'Redeem - Free Shipping' },
  { value: 'redeem_gift', label: 'Redeem - Gift' },
  { value: 'expire', label: 'Expired' },
  { value: 'adjust', label: 'Adjustment' },
];

export default function LoyaltyClient({
  initialStats,
  initialTransactions,
  initialTotal,
  tiers,
  earningRules: initialEarningRules,
  redemptionRules: initialRedemptionRules,
  initialDirectCheckoutConfig,
  initialMembers = [],
}: LoyaltyClientProps) {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions' | 'tiers' | 'earning' | 'redemption'>('overview');
  const [transactions, setTransactions] = useState(initialTransactions);
  const [totalTransactions, setTotalTransactions] = useState(initialTotal);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);
  const [isLoading, setIsLoading] = useState(false);

  const [earningRules, setEarningRules] = useState<LoyaltyEarningRule[]>(initialEarningRules);
  const [redemptionRules, setRedemptionRules] = useState<LoyaltyRedemptionRule[]>(initialRedemptionRules);
  const [directCheckout, setDirectCheckout] = useState<DirectCheckoutRedemptionConfig>(
    initialDirectCheckoutConfig || DEFAULT_DIRECT_CHECKOUT_REDEMPTION
  );
  const [savingRules, setSavingRules] = useState(false);

  const [editingEarningRule, setEditingEarningRule] = useState<LoyaltyEarningRule | null>(null);
  const [editingRedemptionRule, setEditingRedemptionRule] = useState<LoyaltyRedemptionRule | null>(null);

  const [members, setMembers] = useState<LoyaltyMemberOption[]>(initialMembers);
  const [memberSearch, setMemberSearch] = useState('');
  const [searchingMembers, setSearchingMembers] = useState(false);

  const [filters, setFilters] = useState({
    search: '',
    type: '',
    dateFrom: '',
    dateTo: '',
  });
  const [pointsDialog, setPointsDialog] = useState<{
    open: boolean;
    mode: 'add' | 'deduct';
    userId: string;
    userName: string;
  }>({ open: false, mode: 'add', userId: '', userName: '' });
  const [pointsForm, setPointsForm] = useState({
    points: '',
    type: 'earn_manual' as LoyaltyTransactionType,
    description: '',
    expiresAt: '',
  });

  const handleMemberSearch = useCallback(async (q: string) => {
    setMemberSearch(q);
    setSearchingMembers(true);
    try {
      const res = await fetch(`/api/admin/loyalty?action=search-members&q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.members)) {
        setMembers(data.members);
      }
    } catch {
      // Non-fatal
    } finally {
      setSearchingMembers(false);
    }
  }, []);

  const persistRulesConfig = async (next: {
    earningRules?: LoyaltyEarningRule[];
    redemptionRules?: LoyaltyRedemptionRule[];
    directCheckoutRedemption?: DirectCheckoutRedemptionConfig;
  }, successMsg: string) => {
    setSavingRules(true);
    try {
      const res = await fetch('/api/admin/loyalty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-rules',
          config: {
            earningRules: next.earningRules ?? earningRules,
            redemptionRules: next.redemptionRules ?? redemptionRules,
            directCheckoutRedemption: next.directCheckoutRedemption ?? directCheckout,
          },
        }),
      });
      const data = await res.json();
      if (!data.success || !data.config) {
        addToast({ title: 'Save Failed', type: 'error', message: data.error || 'Could not update loyalty rules.' });
        return false;
      }
      setEarningRules(data.config.earningRules);
      setRedemptionRules(data.config.redemptionRules);
      setDirectCheckout(data.config.directCheckoutRedemption);
      addToast({ title: 'Rules Saved', type: 'success', message: successMsg });
      return true;
    } catch {
      addToast({ title: 'Error', type: 'error', message: 'Failed to save loyalty rules.' });
      return false;
    } finally {
      setSavingRules(false);
    }
  };

  const totalPages = Math.ceil(totalTransactions / pageSize);

  const fetchTransactions = useCallback(async (page = 1) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        action: 'transactions',
        page: page.toString(),
        limit: pageSize.toString(),
      });
      if (filters.type) params.set('type', filters.type);
      if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters.dateTo) params.set('dateTo', filters.dateTo);

      const res = await fetch(`/api/admin/loyalty?${params}`);
      const data = await res.json();
      if (data.success) {
        setTransactions(data.transactions || []);
        setTotalTransactions(data.total || 0);
      }
    } catch (error) {
      console.error('Fetch transactions error:', error);
      addToast({ title: 'Error', type: 'error', message: 'Failed to fetch transactions' });
    } finally {
      setIsLoading(false);
    }
  }, [filters, pageSize, addToast]);

  const handleAddPoints = async () => {
    if (!pointsDialog.userId || !pointsForm.points || !pointsForm.description) {
      addToast({ title: 'Validation Error', type: 'error', message: 'Please fill all required fields' });
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/loyalty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: pointsDialog.mode === 'add' ? 'add-points' : 'deduct-points',
          userId: pointsDialog.userId,
          points: parseInt(pointsForm.points),
          type: pointsForm.type,
          description: pointsForm.description,
          expiresAt: pointsForm.expiresAt || undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        addToast({ title: 'Success', type: 'success', message: pointsDialog.mode === 'add' ? 'Points added successfully' : 'Points deducted successfully' });
        setPointsDialog({ open: false, mode: 'add', userId: '', userName: '' });
        setPointsForm({ points: '', type: 'earn_manual', description: '', expiresAt: '' });
        fetchTransactions(currentPage);
      } else {
        addToast({ title: 'Error', type: 'error', message: data.error || 'Failed to process' });
      }
    } catch (error) {
      console.error('Add points error:', error);
      addToast({ title: 'Error', type: 'error', message: 'Failed to process points' });
    } finally {
      setIsLoading(false);
    }
  };

  const formatPoints = (points: number) => {
    return points >= 0 ? `+${points.toLocaleString()}` : `${points.toLocaleString()}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <motion.div
        className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <h1 className="text-[var(--font-display)] text-3xl font-medium text-[var(--color-ink)]">Loyalty Program</h1>
          <p className="text-[var(--color-slate)] mt-1">Manage loyalty points, tiers, and rewards</p>
        </div>
      </motion.div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="space-y-6">
        <TabsList className="grid grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="tiers">Tiers</TabsTrigger>
          <TabsTrigger value="earning">Earning Rules</TabsTrigger>
          <TabsTrigger value="redemption">Redemption Rules</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {/* Stats Grid */}
          <motion.div
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {[
              { label: 'Total Members', value: initialStats.totalMembers.toLocaleString(), icon: Users, color: 'var(--color-info)' },
              { label: 'Active Members', value: initialStats.activeMembers.toLocaleString(), icon: User, color: 'var(--color-success)' },
              { label: 'Points Issued', value: initialStats.totalPointsIssued.toLocaleString(), icon: Coins, color: 'var(--color-gold)' },
              { label: 'Pending Order Pts', value: (initialStats.pendingOrderPoints ?? 0).toLocaleString(), icon: History, color: 'var(--color-warning)' },
              { label: 'Points Redeemed', value: initialStats.totalPointsRedeemed.toLocaleString(), icon: Gift, color: 'var(--color-purple)' },
              { label: 'Avg Points/Member', value: initialStats.avgPointsPerMember.toLocaleString(), icon: TrendingUp, color: 'var(--color-teal)' },
            ].map((stat, index) => (
              <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + index * 0.05 }}>
                <Card variant="elevated" padding="lg" className="h-full">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm text-[var(--color-slate)] mb-1">{stat.label}</p>
                      <p className="text-3xl font-bold text-[var(--color-ink)] tabular-nums">{stat.value}</p>
                    </div>
                    <div className="w-12 h-12 rounded-[var(--radius-xl)] bg-[var(--color-gold-light)] flex items-center justify-center text-2xl">
                      <stat.icon className="h-6 w-6" style={{ color: stat.color }} />
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </motion.div>

          {/* Tier Distribution */}
          <motion.div
            className="grid lg:grid-cols-2 gap-6"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card variant="elevated" padding="lg">
              <CardHeader>
                <CardTitle className="text-[var(--font-display)] text-lg">Tier Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {tiers.map((tier) => {
                    const count = initialStats.tierDistribution[tier.name] || 0;
                    const percentage = initialStats.totalMembers > 0 ? (count / initialStats.totalMembers) * 100 : 0;
                    return (
                      <div key={tier.name} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{tier.icon}</span>
                            <span className="font-medium text-[var(--color-ink)]">{tier.label}</span>
                          </div>
                          <span className="font-mono font-bold text-[var(--color-ink)]">{count} ({percentage.toFixed(1)}%)</span>
                        </div>
                        <div className="h-2 bg-[var(--color-whisper)] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${percentage}%`, backgroundColor: tier.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Recent Transactions */}
            <Card variant="elevated" padding="lg">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-[var(--font-display)] text-lg">Recent Transactions</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab('transactions')}>
                    View All
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-[var(--color-whisper)]">
                  {initialStats.recentTransactions.length > 0 ? (
                    initialStats.recentTransactions.map((tx) => (
                      <div key={tx.id} className="py-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn('px-2 py-1 text-xs font-medium rounded-full', TRANSACTION_TYPE_COLORS[tx.type as LoyaltyTransactionType] || '')}>
                            {TRANSACTION_TYPE_LABELS[tx.type as LoyaltyTransactionType] || tx.type}
                          </div>
                          <div>
                            <p className="font-medium text-[var(--color-ink)]">{tx.profiles?.full_name || tx.profiles?.email || 'Unknown'}</p>
                            <p className="text-sm text-[var(--color-slate)]">{tx.description}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className={cn('font-mono font-bold', tx.points >= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]')}>
                            {formatPoints(tx.points)}
                          </span>
                          <span className="text-sm text-[var(--color-slate)]">{formatDate(tx.created_at)}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-8 text-center text-[var(--color-slate)]">No recent transactions</div>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* Transactions Tab */}
        <TabsContent value="transactions">
          <Card variant="elevated" padding="none">
            <CardHeader className="p-6 border-b border-[var(--color-whisper)]">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">All Transactions</h2>
                  <p className="text-[var(--color-slate)]">View and manage loyalty point transactions</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--color-mist)]" />
                    <Input
                      placeholder="Search user..."
                      value={filters.search}
                      onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
                      className="pl-10 w-64"
                    />
                  </div>
                  <Select value={filters.type} onValueChange={(v) => setFilters(f => ({ ...f, type: v }))}>
                    <SelectTrigger className="w-48">
                      <SelectValue placeholder="All Types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Types</SelectItem>
                      {TRANSACTION_TYPES.map(t => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) => setFilters(f => ({ ...f, dateFrom: e.target.value }))}
                    placeholder="From"
                    className="w-40"
                  />
                  <Input
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) => setFilters(f => ({ ...f, dateTo: e.target.value }))}
                    placeholder="To"
                    className="w-40"
                  />
                  <Button variant="outline" onClick={() => setFilters({ search: '', type: '', dateFrom: '', dateTo: '' })}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Clear
                  </Button>
                  <Button variant="primary" onClick={() => setPointsDialog({ open: true, mode: 'add', userId: '', userName: 'Select User' })}>
                    <Plus className="h-4 w-4 mr-2" />
                    Adjust Points
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Points</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead>Expires</TableHead>
                      <TableHead className="text-right">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-6 h-6 border-2 border-[var(--color-gold)] border-t-transparent rounded-full animate-spin" />
                            <span className="text-[var(--color-slate)]">Loading...</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : transactions.length > 0 ? (
                      transactions.map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-[var(--color-gold-light)] flex items-center justify-center">
                                <span className="font-display text-[var(--color-gold-text)] font-bold text-sm">
                                  {tx.profiles?.full_name?.charAt(0) || tx.profiles?.email?.charAt(0) || 'U'}
                                </span>
                              </div>
                              <div>
                                <p className="font-medium text-[var(--color-ink)]">{tx.profiles?.full_name || 'Unknown'}</p>
                                <p className="text-sm text-[var(--color-slate)]">{tx.profiles?.email}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn('gap-1', TRANSACTION_TYPE_COLORS[tx.type as LoyaltyTransactionType] || '')}>
                              {TRANSACTION_TYPE_LABELS[tx.type as LoyaltyTransactionType] || tx.type}
                            </Badge>
                          </TableCell>
                          <TableCell className={cn('font-mono font-bold', tx.points >= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]')}>
                            {formatPoints(tx.points)}
                          </TableCell>
                          <TableCell className="max-w-xs truncate">{tx.description}</TableCell>
                          <TableCell>{tx.order_id ? tx.order_id.slice(-8).toUpperCase() : '-'}</TableCell>
                          <TableCell>{tx.expires_at ? formatDate(tx.expires_at) : '-'}</TableCell>
                          <TableCell className="text-right text-[var(--color-slate)]">{formatDate(tx.created_at)}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-[var(--color-slate)]">No transactions found</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} className="py-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-[var(--color-slate)]">
                            Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalTransactions)} of {totalTransactions}
                          </span>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1 || isLoading}>
                              <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <span className="px-3 text-sm font-medium text-[var(--color-ink)]">
                              Page {currentPage} of {totalPages || 1}
                            </span>
                            <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages || isLoading}>
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tiers Tab */}
        <TabsContent value="tiers">
          <Card variant="elevated" padding="lg">
            <CardHeader>
              <CardTitle className="text-[var(--font-display)] text-lg">Loyalty Tiers</CardTitle>
              <p className="text-[var(--color-slate)]">Configure tier thresholds and benefits</p>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                {tiers.map((tier) => (
                  <motion.div
                    key={tier.name}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="p-6 border border-[var(--color-whisper)] rounded-[var(--radius-xl)] hover:shadow-[var(--shadow-md)] transition-shadow relative overflow-hidden"
                    style={{ borderTop: `4px solid ${tier.color}` }}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-4xl">{tier.icon}</span>
                      <Badge className="text-xs" style={{ backgroundColor: `${tier.color}20`, color: tier.color }}>
                        {tier.label}
                      </Badge>
                    </div>
                    <h3 className="text-[var(--font-display)] text-xl font-medium text-[var(--color-ink)] mb-2">{tier.label}</h3>
                    <p className="text-sm text-[var(--color-slate)] mb-4">
                      {tier.maxPoints
                        ? `${tier.minPoints.toLocaleString()} - ${tier.maxPoints.toLocaleString()} points`
                        : `${tier.minPoints.toLocaleString()}+ points`}
                    </p>
                    <div className="space-y-2 mb-4">
                      {tier.benefits.map((benefit, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm text-[var(--color-slate)]">
                          <svg className="h-4 w-4 text-[var(--color-success)] flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                          {benefit}
                        </div>
                      ))}
                    </div>
                    <div className="pt-4 border-t border-[var(--color-whisper)]">
                      <span className="text-xs text-[var(--color-mist)]">Members: {initialStats.tierDistribution[tier.name] || 0}</span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Earning Rules Tab */}
        <TabsContent value="earning" className="space-y-6">
          <Card variant="elevated" padding="lg">
            <CardHeader>
              <CardTitle className="text-[var(--font-display)] text-lg">Earning Rules (1 Loyalty Point = ₹1)</CardTitle>
              <p className="text-[var(--color-slate)]">Configure how many points customers earn for signup, referrals, orders, reviews, and birthdays.</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {earningRules.map((rule) => (
                  <div key={rule.id} className="p-4 border border-[var(--color-whisper)] rounded-[var(--radius-lg)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="text-[var(--font-display)] text-base font-medium text-[var(--color-ink)]">{rule.name}</h4>
                        <Badge variant={rule.isActive ? 'success' : 'default'}>{rule.isActive ? 'Active' : 'Inactive'}</Badge>
                      </div>
                      <p className="text-sm text-[var(--color-slate)]">{rule.description}</p>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm text-[var(--color-slate)]">
                        {rule.id === 'purchase_base' ? (
                          <span>
                            <strong>{rule.pointsPerAmount}</strong> point{rule.pointsPerAmount !== 1 ? 's' : ''} (₹{rule.pointsPerAmount}) per <strong>₹{rule.amount}</strong> spent · <span className="text-amber-700 font-medium">Pending until return period ends</span>
                          </span>
                        ) : (
                          <span>
                            <strong>{rule.pointsPerAmount}</strong> point{rule.pointsPerAmount !== 1 ? 's' : ''} (₹{rule.pointsPerAmount} value)
                          </span>
                        )}
                        <span>Multiplier: {rule.multiplier}x</span>
                        <span>Applies to: {rule.appliesTo}</span>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setEditingEarningRule({ ...rule })}>
                      <Edit className="h-4 w-4 mr-2" /> Edit
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card variant="elevated" padding="lg">
            <CardHeader>
              <CardTitle className="text-[var(--font-display)] text-lg">Checkout Redemption Settings (1 Point = ₹1)</CardTitle>
              <p className="text-[var(--color-slate)]">Allow customers to apply loyalty points directly while placing a new order.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4 items-end">
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)] cursor-pointer text-sm font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={directCheckout.enabled}
                    onChange={(e) => setDirectCheckout((c) => ({ ...c, enabled: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--color-gold)]"
                  />
                  <span>Enable Direct Points at Checkout</span>
                </label>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                    Min Points to Redeem per Order
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={directCheckout.minPointsToRedeem}
                    onChange={(e) =>
                      setDirectCheckout((c) => ({
                        ...c,
                        minPointsToRedeem: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
                      }))
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                    Max Order % Payable with Points (1–100%)
                  </label>
                  <Input
                    type="number"
                    min="1"
                    max="100"
                    value={directCheckout.maxOrderPercent}
                    onChange={(e) =>
                      setDirectCheckout((c) => ({
                        ...c,
                        maxOrderPercent: Math.min(100, Math.max(1, parseInt(e.target.value || '100', 10) || 100)),
                      }))
                    }
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  disabled={savingRules}
                  onClick={() =>
                    persistRulesConfig(
                      { directCheckoutRedemption: directCheckout },
                      'Checkout point redemption policy updated (1 pt = ₹1).'
                    )
                  }
                >
                  {savingRules ? 'Saving...' : 'Save Checkout Policy'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Redemption Rules Tab */}
        <TabsContent value="redemption">
          <Card variant="elevated" padding="lg">
            <CardHeader>
              <CardTitle className="text-[var(--font-display)] text-lg">Voucher Redemption Rules</CardTitle>
              <p className="text-[var(--color-slate)]">Configure optional voucher presets customers can unlock in addition to direct checkout point redemption (1 pt = ₹1).</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {redemptionRules.map((rule) => (
                  <div key={rule.id} className="p-4 border border-[var(--color-whisper)] rounded-[var(--radius-lg)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="text-[var(--font-display)] text-base font-medium text-[var(--color-ink)]">{rule.name}</h4>
                        <Badge variant={rule.isActive ? 'success' : 'default'}>{rule.isActive ? 'Active' : 'Inactive'}</Badge>
                      </div>
                      <p className="text-sm text-[var(--color-slate)]">{rule.description}</p>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm text-[var(--color-slate)]">
                        <span className="font-medium text-[var(--color-error)]">{rule.pointsRequired.toLocaleString()} points</span>
                        {rule.rewardType === 'discount_fixed' && (
                          <span>₹{rule.rewardValue} off</span>
                        )}
                        {rule.rewardType === 'discount_percent' && (
                          <span>{rule.rewardValue}% off</span>
                        )}
                        {rule.rewardType === 'free_shipping' && (
                          <span className="flex items-center gap-1"><Truck className="h-4 w-4" /> Free Shipping</span>
                        )}
                        {rule.rewardType === 'gift' && (
                          <span className="flex items-center gap-1"><Gift className="h-4 w-4" /> Gift</span>
                        )}
                        {rule.minOrderAmount !== undefined && rule.minOrderAmount > 0 && (
                          <span>Min order: ₹{rule.minOrderAmount}</span>
                        )}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setEditingRedemptionRule({ ...rule })}>
                      <Edit className="h-4 w-4 mr-2" /> Edit
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Earning Rule Modal */}
      <Modal
        isOpen={Boolean(editingEarningRule)}
        onClose={() => setEditingEarningRule(null)}
        title={`Edit Rule: ${editingEarningRule?.name || ''}`}
        description="Customize how many loyalty points (1 pt = ₹1) customers earn for this condition."
        size="md"
      >
        {editingEarningRule && (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={editingEarningRule.isActive}
                onChange={(e) =>
                  setEditingEarningRule((prev) => (prev ? { ...prev, isActive: e.target.checked } : prev))
                }
                className="h-4 w-4 accent-[var(--color-gold)]"
              />
              <span>Rule Active</span>
            </label>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">
                {editingEarningRule.id === 'purchase_base' ? 'Points Awarded per Spend Block' : 'Points Awarded'}
              </label>
              <Input
                type="number"
                min="0"
                value={editingEarningRule.pointsPerAmount}
                onChange={(e) =>
                  setEditingEarningRule((prev) =>
                    prev ? { ...prev, pointsPerAmount: Math.max(0, parseInt(e.target.value || '0', 10) || 0) } : prev
                  )
                }
              />
            </div>

            {editingEarningRule.id === 'purchase_base' && (
              <div>
                <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">
                  Per Spend Amount (₹)
                </label>
                <Input
                  type="number"
                  min="1"
                  value={editingEarningRule.amount}
                  onChange={(e) =>
                    setEditingEarningRule((prev) =>
                      prev ? { ...prev, amount: Math.max(1, parseInt(e.target.value || '1', 10) || 1) } : prev
                    )
                  }
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">
                Multiplier (e.g. 1 = standard, 2 = 2x promo)
              </label>
              <Input
                type="number"
                step="0.25"
                min="0"
                value={editingEarningRule.multiplier}
                onChange={(e) =>
                  setEditingEarningRule((prev) =>
                    prev ? { ...prev, multiplier: Math.max(0, parseFloat(e.target.value || '1') || 0) } : prev
                  )
                }
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Description</label>
              <Input
                value={editingEarningRule.description}
                onChange={(e) =>
                  setEditingEarningRule((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                }
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setEditingEarningRule(null)} disabled={savingRules}>
                Cancel
              </Button>
              <Button
                disabled={savingRules}
                onClick={async () => {
                  if (!editingEarningRule) return;
                  const updated = earningRules.map((r) =>
                    r.id === editingEarningRule.id ? editingEarningRule : r
                  );
                  const ok = await persistRulesConfig(
                    { earningRules: updated },
                    `${editingEarningRule.name} rule updated successfully.`
                  );
                  if (ok) setEditingEarningRule(null);
                }}
              >
                {savingRules ? 'Saving...' : 'Save Rule'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Redemption Rule Modal */}
      <Modal
        isOpen={Boolean(editingRedemptionRule)}
        onClose={() => setEditingRedemptionRule(null)}
        title={`Edit Reward: ${editingRedemptionRule?.name || ''}`}
        description="Update voucher points required, discount value, and minimum order amount."
        size="md"
      >
        {editingRedemptionRule && (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={editingRedemptionRule.isActive}
                onChange={(e) =>
                  setEditingRedemptionRule((prev) => (prev ? { ...prev, isActive: e.target.checked } : prev))
                }
                className="h-4 w-4 accent-[var(--color-gold)]"
              />
              <span>Reward Active</span>
            </label>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Reward Title</label>
              <Input
                value={editingRedemptionRule.name}
                onChange={(e) =>
                  setEditingRedemptionRule((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Points Required</label>
                <Input
                  type="number"
                  min="1"
                  value={editingRedemptionRule.pointsRequired}
                  onChange={(e) =>
                    setEditingRedemptionRule((prev) =>
                      prev ? { ...prev, pointsRequired: Math.max(1, parseInt(e.target.value || '1', 10) || 1) } : prev
                    )
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">
                  {editingRedemptionRule.rewardType === 'discount_percent' ? 'Discount (%)' : 'Reward Value (₹)'}
                </label>
                <Input
                  type="number"
                  min="0"
                  disabled={editingRedemptionRule.rewardType === 'free_shipping'}
                  value={editingRedemptionRule.rewardValue}
                  onChange={(e) =>
                    setEditingRedemptionRule((prev) =>
                      prev ? { ...prev, rewardValue: Math.max(0, parseInt(e.target.value || '0', 10) || 0) } : prev
                    )
                  }
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Min Order Amount (₹)</label>
              <Input
                type="number"
                min="0"
                value={editingRedemptionRule.minOrderAmount ?? 0}
                onChange={(e) =>
                  setEditingRedemptionRule((prev) =>
                    prev ? { ...prev, minOrderAmount: Math.max(0, parseInt(e.target.value || '0', 10) || 0) } : prev
                  )
                }
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Description</label>
              <Input
                value={editingRedemptionRule.description}
                onChange={(e) =>
                  setEditingRedemptionRule((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                }
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setEditingRedemptionRule(null)} disabled={savingRules}>
                Cancel
              </Button>
              <Button
                disabled={savingRules}
                onClick={async () => {
                  if (!editingRedemptionRule) return;
                  const updated = redemptionRules.map((r) =>
                    r.id === editingRedemptionRule.id ? editingRedemptionRule : r
                  );
                  const ok = await persistRulesConfig(
                    { redemptionRules: updated },
                    `${editingRedemptionRule.name} reward updated successfully.`
                  );
                  if (ok) setEditingRedemptionRule(null);
                }}
              >
                {savingRules ? 'Saving...' : 'Save Reward'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Adjust Points Modal */}
      <Modal
        isOpen={pointsDialog.open}
        onClose={() => setPointsDialog({ open: false, mode: 'add', userId: '', userName: '' })}
        title={pointsDialog.mode === 'add' ? 'Add Loyalty Points' : 'Deduct Loyalty Points'}
        description={pointsDialog.userId ? `Adjust loyalty points for ${pointsDialog.userName}` : 'Search & select a customer below'}
        size="md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={pointsDialog.mode === 'add' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setPointsDialog((d) => ({ ...d, mode: 'add' }))}
            >
              Add Points (+)
            </Button>
            <Button
              type="button"
              variant={pointsDialog.mode === 'deduct' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setPointsDialog((d) => ({ ...d, mode: 'deduct' }))}
            >
              Deduct Points (-)
            </Button>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Select Customer *</label>
            <Input
              value={memberSearch}
              onChange={(e) => handleMemberSearch(e.target.value)}
              placeholder="Search customer by name or email..."
              className="mb-2"
            />
            <div className="max-h-36 overflow-y-auto border border-[var(--color-whisper)] rounded-lg divide-y divide-[var(--color-whisper)] bg-white">
              {searchingMembers ? (
                <p className="p-3 text-xs text-[var(--color-slate)]">Searching members...</p>
              ) : members.length === 0 ? (
                <p className="p-3 text-xs text-[var(--color-slate)]">No matching customers found.</p>
              ) : (
                members.map((m) => {
                  const selected = pointsDialog.userId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setPointsDialog((d) => ({
                          ...d,
                          userId: m.id,
                          userName: m.full_name || m.email,
                        }))
                      }
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                        selected
                          ? 'bg-[var(--color-gold)]/15 font-semibold text-[var(--color-ink)]'
                          : 'hover:bg-[var(--color-snow)] text-[var(--color-ink)]'
                      }`}
                    >
                      <span className="truncate pr-2">
                        {m.full_name || 'Customer'} <span className="text-[var(--color-slate)]">({m.email})</span>
                      </span>
                      <span className="shrink-0 font-mono text-[var(--color-gold)]">
                        {m.loyalty_points.toLocaleString('en-IN')} pts
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Points</label>
            <Input
              type="number"
              min="1"
              value={pointsForm.points}
              onChange={(e) => setPointsForm(f => ({ ...f, points: e.target.value }))}
              placeholder="Enter points"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Transaction Type</label>
            <Select value={pointsForm.type} onValueChange={(v) => setPointsForm(f => ({ ...f, type: v as LoyaltyTransactionType }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSACTION_TYPES.map(t => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Description</label>
            <Input
              value={pointsForm.description}
              onChange={(e) => setPointsForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Reason for adjustment"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1">Expires At (optional)</label>
            <Input
              type="date"
              value={pointsForm.expiresAt}
              onChange={(e) => setPointsForm(f => ({ ...f, expiresAt: e.target.value }))}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setPointsDialog({ open: false, mode: 'add', userId: '', userName: '' })}>Cancel</Button>
          <Button onClick={handleAddPoints} disabled={isLoading}>
            {isLoading ? 'Processing...' : pointsDialog.mode === 'add' ? 'Add Points' : 'Deduct Points'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}