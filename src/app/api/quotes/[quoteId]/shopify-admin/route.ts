import {NextResponse} from 'next/server';

import {getCurrentProfile} from '@/lib/auth';
import {getDraftOrderState, shopifyAdminUrl} from '@/lib/integrations/shopify';
import {getAccessibleQuote, isQuoteTeam} from '@/lib/quotes';
import {createAdminClient} from '@/lib/supabase/admin.server';

// Team only: opens the order (or, before payment, the draft order) of a quote in the Shopify admin.
export async function GET(_request: Request, {params}: {params: Promise<{quoteId: string}>}) {
  const profile = await getCurrentProfile();
  if (!profile || !isQuoteTeam(profile)) return NextResponse.json({error: 'Accesso non autorizzato.'}, {status: 403});
  const {quoteId} = await params;
  const quote = await getAccessibleQuote(profile, quoteId);
  if (!quote) return NextResponse.json({error: 'Preventivo non trovato.'}, {status: 404});
  const {data: row} = await createAdminClient().from('quote_requests').select('draft_order_id').eq('id', quote.id).maybeSingle();
  const draftId = (row?.draft_order_id as string | null) || null;
  if (!draftId) return NextResponse.json({error: 'Questo preventivo non ha ancora un ordine su Shopify.'}, {status: 404});
  const state = await getDraftOrderState(draftId).catch(() => null);
  const numeric = (gid: string) => gid.split('/').pop() || '';
  return NextResponse.redirect(state?.orderId ? shopifyAdminUrl(`orders/${numeric(state.orderId)}`) : shopifyAdminUrl(`draft_orders/${numeric(draftId)}`));
}
