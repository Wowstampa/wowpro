import {AppShell} from '@/components/app-shell';
import {requireProfile} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin.server';
import {countUnread} from '@/lib/support';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({children}: {children: React.ReactNode}) {
  const profile = await requireProfile(['staff', 'admin']);
  const admin = createAdminClient();
  // Account managers see the badges of their own clients; admins see everything.
  const scoped = profile.role !== 'admin';
  const companyIds = scoped ? ((await admin.from('companies').select('id').eq('account_manager_id', profile.id)).data || []).map((row) => row.id as string) : [];
  const scope = scoped ? (companyIds.length ? companyIds : ['00000000-0000-0000-0000-000000000000']) : null;
  const requestsQuery = admin.from('graphic_requests').select('*', {count: 'exact', head: true}).eq('status', 'new');
  const newQuotesQuery = admin.from('quote_requests').select('*', {count: 'exact', head: true}).eq('status', 'new');
  const receiptsQuery = admin.from('quote_requests').select('*', {count: 'exact', head: true}).eq('status', 'quoted').not('offer->receipt', 'is', null);
  const [{count: requestCount}, {count: feedbackCount}, {count: newQuotes}, {count: receipts}, support] = await Promise.all([
    scope ? requestsQuery.in('company_id', scope) : requestsQuery,
    admin.from('feedback').select('*', {count: 'exact', head: true}).eq('status', 'new'),
    // Preventivi: new requests waiting for an offer, and bank transfer receipts to verify.
    scope ? newQuotesQuery.in('company_id', scope) : newQuotesQuery,
    scope ? receiptsQuery.in('company_id', scope) : receiptsQuery,
    countUnread(profile).catch(() => 0),
  ]);
  return <AppShell isAdministrator={profile.role === 'admin'} mode="admin" notificationCounts={{requests: requestCount || 0, feedback: feedbackCount || 0, quotes: (newQuotes || 0) + (receipts || 0), support}} operatorName={profile.full_name || profile.email}>{children}</AppShell>;
}
