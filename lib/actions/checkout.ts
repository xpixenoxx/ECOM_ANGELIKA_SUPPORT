'use server';

import { headers } from 'next/headers';
import { randomInt } from '@/lib/utils/edge-crypto';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { OPS_ADMIN_ROLES, requireAdminRole } from '@/lib/supabase/admin-auth';
import {
  createOrderReceiptToken,
  verifyCheckoutVerificationToken,
  verifyOrderReceiptToken,
} from '@/lib/utils/order-access-token';
import { checkRateLimitAsync, getClientIpFromHeaders } from '@/lib/utils/rate-limit';
import { getRazorpayConfig, type RazorpayMode } from '@/lib/env';
import { safeRevalidatePath } from '@/lib/utils/revalidate';
import { calculateOrderTotals, PRICING_CONSTANTS, toPaise, type CouponSpec } from '@/lib/pricing';
import {
  isCouponAccessibleToUser,
  normalizeCouponVisibility,
} from '@/lib/utils/coupon-access';
import {
  getCouponVisibilityRegistry,
  hydrateCouponVisibility,
} from '@/lib/services/coupon-visibility-store';
import { resolveCouponUserById } from '@/lib/utils/resolve-coupon-user';
import { normalizeAddress } from '@/lib/utils/address';
import {
  INDIAN_PINCODE_REGEX,
  INDIAN_PHONE_REGEX,
  UUID_REGEX,
  normalizeIndianPhone,
  stripHtmlTags,
} from '@/lib/validators/commerce';
import { pickBestVariant, resolveAliasedSlug } from '@/lib/utils/product-slug-aliases';
import {
  RAZORPAY_MIN_INR_PAISE,
  captureRazorpayPayment,
  createRazorpayGatewayOrder,
  fetchRazorpayPayment,
  verifyRazorpayCheckoutSignature,
} from '@/lib/services/razorpay';
import { confirmAndMarkOrderPaid } from '@/lib/services/payment-lifecycle';
import {
  recordPendingOrderLoyaltyPointsInternal,
  refundLoyaltyPointsForOrderInternal,
  reserveLoyaltyPointsForOrderInternal,
} from '@/lib/services/loyalty-engine';
import { sendOrderConfirmedNotification } from '@/lib/actions/notifications';
import { getCheckoutOtpStatus } from '@/lib/actions/checkout-otp';
import type { CartItem, Address, AppliedCoupon } from '@/types/commerce';
import type { Json } from '@/types/database';

function getSafeCheckoutIp(): string {
  try {
    return getClientIpFromHeaders(headers());
  } catch {
    return 'unknown';
  }
}

async function getSupabaseClient() {
  return createServerClient();
}

export interface OrderData {
  items: CartItem[];
  shippingAddress: Address;
  billingAddress?: Address;
  paymentMethod: 'razorpay' | 'cod';
  email: string;
  phone: string;
  notes?: string;
  coupon?: AppliedCoupon;
  loyaltyPointsToRedeem?: number;
  userId?: string;
  giftWrap?: boolean;
  giftMessage?: string;
  whatsappOptIn?: boolean;
  idempotencyKey?: string;
  checkoutVerificationToken?: string;
}

export interface CreateOrderResult {
  success: boolean;
  orderId?: string;
  orderNumber?: string;
  razorpayOrderId?: string;
  razorpayKeyId?: string;
  razorpayMode?: RazorpayMode | null;
  amountPaise?: number;
  currency?: string;
  receiptToken?: string;
  error?: string;
}

function formatCouponRpcError(message: string): string {
  if (message.includes('COUPON_INVALID')) return 'Coupon is invalid or inactive';
  if (message.includes('COUPON_NOT_STARTED')) return 'Coupon is not active yet';
  if (message.includes('COUPON_EXPIRED')) return 'Coupon has expired';
  if (message.includes('COUPON_EXHAUSTED')) return 'Coupon usage limit reached';
  if (message.includes('COUPON_MIN_ORDER'))
    return message.split('COUPON_MIN_ORDER:')[1] || 'Minimum order value not met for coupon';
  if (message.includes('COUPON_USER_LIMIT'))
    return 'You have already used this coupon the maximum number of times';
  if (message.includes('COUPON_FIRST_ORDER_ONLY'))
    return 'This coupon is valid only on your first order';
  if (message.includes('COUPON_PRIVATE_FORBIDDEN'))
    return 'This coupon is private and not available for your account';
  return 'Coupon could not be applied';
}

function formatInventoryRpcError(message: string): string {
  if (message.includes('INSUFFICIENT_STOCK:')) {
    return `Sorry, insufficient stock for ${message.split('INSUFFICIENT_STOCK:')[1]}`;
  }
  if (message.includes('VARIANT_UNAVAILABLE:')) {
    return 'One or more selected garment sizes are no longer available.';
  }
  return 'Selected inventory is currently unavailable. Please review your bag.';
}

async function reserveInventoryCasFallback(
  supabase: typeof supabaseAdmin,
  orderId: string,
  items: Array<{ variant_id: string; product_id: string; product_name: string; size: string; quantity: number }>
): Promise<{
  ok: boolean;
  error?: string;
  decremented: Array<{ variant_id: string; quantity: number; usedReservationTable: boolean }>;
}> {
  const decremented: Array<{ variant_id: string; quantity: number; usedReservationTable: boolean }> = [];

  const rollback = async () => {
    for (const d of decremented) {
      if (d.usedReservationTable) {
        try {
          await supabase
            .from('inventory_reservations')
            .update({ status: 'released', released_at: new Date().toISOString() })
            .eq('order_id', orderId)
            .eq('variant_id', d.variant_id);
        } catch {
          // Non-blocking
        }
      }
      const { data: curr } = await supabase
        .from('product_variants')
        .select('inventory_quantity')
        .eq('id', d.variant_id)
        .maybeSingle();
      if (curr) {
        await supabase
          .from('product_variants')
          .update({
            inventory_quantity: Number(curr.inventory_quantity ?? 0) + d.quantity,
            updated_at: new Date().toISOString(),
          })
          .eq('id', d.variant_id);
      }
    }
  };

  for (const item of items) {
    let reserved = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: variantRow, error: readErr } = await supabase
        .from('product_variants')
        .select('id, inventory_quantity, is_active')
        .eq('id', item.variant_id)
        .maybeSingle();

      if (readErr || !variantRow || variantRow.is_active === false) {
        await rollback();
        return {
          ok: false,
          error: 'One or more selected garment sizes are no longer available.',
          decremented: [],
        };
      }

      const freshStock = Number(variantRow.inventory_quantity ?? 0);
      if (freshStock < item.quantity) {
        await rollback();
        return {
          ok: false,
          error: `Sorry, insufficient stock for ${item.product_name} (${item.size}). Available: ${freshStock}, Requested: ${item.quantity}.`,
          decremented: [],
        };
      }

      const { data: casUpdated, error: casErr } = await supabase
        .from('product_variants')
        .update({
          inventory_quantity: freshStock - item.quantity,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.variant_id)
        .eq('inventory_quantity', freshStock)
        .gte('inventory_quantity', item.quantity)
        .select('id');

      if (!casErr && Array.isArray(casUpdated) && casUpdated.length === 1) {
        let usedReservationTable = false;
        try {
          const { error: resInsErr } = await supabase.from('inventory_reservations').upsert(
            {
              order_id: orderId,
              product_id: item.product_id,
              variant_id: item.variant_id,
              quantity: item.quantity,
              status: 'reserved',
              expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
              released_at: null,
            },
            { onConflict: 'order_id,variant_id' }
          );
          usedReservationTable = !resInsErr;
        } catch {
          usedReservationTable = false;
        }
        decremented.push({
          variant_id: item.variant_id,
          quantity: item.quantity,
          usedReservationTable,
        });
        reserved = true;
        break;
      }
    }

    if (!reserved) {
      await rollback();
      return {
        ok: false,
        error: `Could not reserve inventory for ${item.product_name} due to concurrent updates. Please try again.`,
        decremented: [],
      };
    }
  }

  return { ok: true, decremented };
}

export async function createOrder(orderData: OrderData): Promise<CreateOrderResult> {
  const userClient = await getSupabaseClient();
  const supabase = supabaseAdmin;

  try {
    // 1. Resolve session identity server-side (never trust client userId spoofing)
    const {
      data: { user },
    } = await userClient.auth.getUser();
    const userId = user?.id ?? null;

    // 2. Validate payment method explicitly (Razorpay is sole online gateway + COD)
    if (orderData.paymentMethod !== 'razorpay' && orderData.paymentMethod !== 'cod') {
      return { success: false, error: 'Unsupported payment method. Please select Online Payment (Razorpay) or COD.' };
    }

    // Fail fast before touching DB if Razorpay is selected but misconfigured
    const rzpCfg = orderData.paymentMethod === 'razorpay' ? getRazorpayConfig() : null;
    if (orderData.paymentMethod === 'razorpay') {
      if (rzpCfg?.mismatchError) {
        console.error(
          JSON.stringify({
            service: 'checkout',
            event: 'razorpay_config_mismatch',
            mode: rzpCfg.mode,
            reason: rzpCfg.mismatchError,
          })
        );
        return { success: false, error: 'Online payment configuration mismatch. Please contact support.' };
      }
      if (!rzpCfg?.configured || !rzpCfg.keyId) {
        console.error(
          JSON.stringify({
            service: 'checkout',
            event: 'razorpay_unconfigured',
            hasKeyId: Boolean(rzpCfg?.keyId),
            hasKeySecret: Boolean(rzpCfg?.keySecret),
            mode: rzpCfg?.mode ?? null,
          })
        );
        return { success: false, error: 'Razorpay online payment is currently unavailable. Please try again later or choose Cash on Delivery.' };
      }
    }

    // 3. Validate contact details, addresses, rate limits & quantities
    const cleanEmail = (orderData.email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const cleanPhone = normalizeIndianPhone(orderData.phone || orderData.shippingAddress?.phone || '');
    if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
      return { success: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
    }

    const ip = getSafeCheckoutIp();
    if (ip !== 'unknown') {
      const ipRl = await checkRateLimitAsync(`create_order_ip:${ip}`, 15, 10 * 60 * 1000);
      if (!ipRl.allowed) {
        return {
          success: false,
          error: 'Too many order attempts from this network. Please wait a few minutes and try again.',
        };
      }
    }
    const emailRl = await checkRateLimitAsync(`create_order_email:${cleanEmail}`, 10, 10 * 60 * 1000);
    if (!emailRl.allowed) {
      return {
        success: false,
        error: 'Too many order attempts for this email. Please wait a few minutes and try again.',
      };
    }

    // Server-side Checkout OTP verification gate for unauthenticated COD orders when OTP delivery is configured
    if (orderData.paymentMethod === 'cod' && !userId) {
      const otpStatus = await getCheckoutOtpStatus();
      if (otpStatus.anyOtpReady) {
        const otpVerified = verifyCheckoutVerificationToken(
          cleanEmail,
          cleanPhone,
          orderData.checkoutVerificationToken
        );
        if (!otpVerified) {
          return {
            success: false,
            error: 'Please complete the 6-digit OTP verification in Step 1 before placing a Cash on Delivery order.',
          };
        }
      }
    }

    const cleanShipping = normalizeAddress({
      ...orderData.shippingAddress,
      phone: cleanPhone,
      email: cleanEmail,
    });
    if (!cleanShipping.firstName || !cleanShipping.address1 || !cleanShipping.city || !cleanShipping.state) {
      return { success: false, error: 'Complete delivery address is required.' };
    }
    if (!INDIAN_PINCODE_REGEX.test(cleanShipping.postalCode)) {
      return { success: false, error: 'Please enter a valid 6-digit Indian pincode.' };
    }

    const cleanBilling = orderData.billingAddress
      ? normalizeAddress(orderData.billingAddress)
      : cleanShipping;

    if (!Array.isArray(orderData.items) || orderData.items.length === 0) {
      return { success: false, error: 'Your shopping bag is empty.' };
    }
    if (orderData.items.length > 30) {
      return { success: false, error: 'Maximum 30 items allowed per order.' };
    }

    const mergedItemsMap = new Map<string, CartItem>();
    for (const rawItem of orderData.items) {
      let resolvedVariantId = rawItem.variant_id;

      if (!resolvedVariantId || !UUID_REGEX.test(resolvedVariantId)) {
        try {
          let candidateProductId =
            rawItem.product_id && UUID_REGEX.test(rawItem.product_id)
              ? rawItem.product_id
              : null;

          const slugCandidates = Array.from(
            new Set(
              [
                resolvedVariantId && !resolvedVariantId.startsWith('var-')
                  ? resolveAliasedSlug(resolvedVariantId)
                  : '',
                rawItem.product_name?.trim()
                  ? resolveAliasedSlug(rawItem.product_name.trim())
                  : '',
              ].filter(Boolean)
            )
          );

          for (const slugCandidate of slugCandidates) {
            if (candidateProductId) break;
            const { data: prodBySlug } = await supabase
              .from('products')
              .select('id')
              .eq('slug', slugCandidate)
              .eq('is_active', true)
              .maybeSingle();
            if (prodBySlug?.id) {
              candidateProductId = prodBySlug.id;
              break;
            }
          }

          if (!candidateProductId && rawItem.product_name?.trim()) {
            const { data: prodByName } = await supabase
              .from('products')
              .select('id')
              .ilike('name', rawItem.product_name.trim())
              .eq('is_active', true)
              .limit(1)
              .maybeSingle();
            candidateProductId = prodByName?.id || null;

            if (!candidateProductId) {
              const words = rawItem.product_name
                .trim()
                .split(/\s+/)
                .filter((w) => w.length > 3)
                .slice(0, 2);
              if (words.length > 0) {
                const { data: fuzzyProd } = await supabase
                  .from('products')
                  .select('id')
                  .ilike('name', `%${words.join('%')}%`)
                  .eq('is_active', true)
                  .limit(1)
                  .maybeSingle();
                candidateProductId = fuzzyProd?.id || null;
              }
            }
          }

          if (candidateProductId) {
            const { data: prodVariants } = await supabase
              .from('product_variants')
              .select('id, size, inventory_quantity, is_active, sort_order')
              .eq('product_id', candidateProductId)
              .eq('is_active', true)
              .order('sort_order', { ascending: true });

            const matchedVariant = pickBestVariant(prodVariants || [], rawItem.size);
            if (matchedVariant?.id) {
              resolvedVariantId = matchedVariant.id;
            }
          }
        } catch {
          // Fall through to strict UUID validation below
        }
      }

      if (!resolvedVariantId || !UUID_REGEX.test(resolvedVariantId)) {
        return { success: false, error: 'Invalid variant identifier in bag. Please refresh your bag.' };
      }
      if (!Number.isInteger(rawItem.quantity) || rawItem.quantity < 1 || rawItem.quantity > 10) {
        return { success: false, error: 'Item quantity must be between 1 and 10.' };
      }

      const existing = mergedItemsMap.get(resolvedVariantId);
      const nextQuantity = (existing?.quantity ?? 0) + rawItem.quantity;
      if (nextQuantity > 10) {
        return { success: false, error: 'Item quantity must be between 1 and 10.' };
      }
      mergedItemsMap.set(resolvedVariantId, {
        ...rawItem,
        variant_id: resolvedVariantId,
        quantity: nextQuantity,
      });
    }
    const normalizedItems: CartItem[] = Array.from(mergedItemsMap.values());

    // Deterministic fingerprint of the requested checkout configuration so switching payment
    // method (Razorpay <-> COD), changing cart items, or toggling coupons/gift-wrap NEVER reuses
    // a stale unpaid Razorpay order with mismatched totals.
    const checkoutFingerprint = [
      orderData.paymentMethod,
      (orderData.coupon?.code || '').trim().toUpperCase(),
      `lp:${Math.max(0, Math.floor(Number(orderData.loyaltyPointsToRedeem || 0)))}`,
      orderData.giftWrap ? 'gw1' : 'gw0',
      cleanShipping.postalCode,
      normalizedItems
        .map((i) => `${i.variant_id}:${i.quantity}`)
        .sort()
        .join(','),
    ].join('|');

    // 4. Scoped idempotency check (binds ownership to email or authenticated userId to prevent cross-user token leaks)
    const cleanIdemKey = orderData.idempotencyKey?.trim().slice(0, 100) || null;
    if (cleanIdemKey) {
      const { data: existingOrder } = await supabase
        .from('orders')
        .select('id, order_number, user_id, email, payment_id, payment_method, status, payment_status, total_amount, currency, metadata, created_at')
        .eq('idempotency_key', cleanIdemKey)
        .maybeSingle();

      if (existingOrder) {
        const ownsExisting =
          existingOrder.email.toLowerCase() === cleanEmail ||
          Boolean(userId && existingOrder.user_id && existingOrder.user_id === userId);

        if (!ownsExisting) {
          return {
            success: false,
            error: 'Checkout session expired. Please refresh the page and try again.',
          };
        }

        if (existingOrder.status === 'cancelled') {
          // Prior order with this key failed or expired; detach idempotency_key so a clean retry does not hit 23505
          await supabase
            .from('orders')
            .update({ idempotency_key: null, updated_at: new Date().toISOString() })
            .eq('id', existingOrder.id);
        } else if (existingOrder.payment_status === 'paid' || existingOrder.payment_method === 'cod') {
          // Already paid or confirmed COD — return safely without creating a duplicate order
          return {
            success: true,
            orderId: existingOrder.id,
            orderNumber: existingOrder.order_number,
            razorpayOrderId: existingOrder.payment_id || undefined,
            razorpayKeyId: rzpCfg?.keyId || undefined,
            razorpayMode: rzpCfg?.mode ?? null,
            amountPaise: toPaise(Number(existingOrder.total_amount)),
            currency: existingOrder.currency || 'INR',
            receiptToken: createOrderReceiptToken(existingOrder.id, existingOrder.email),
          };
        } else {
          const existingMeta =
            typeof existingOrder.metadata === 'object' &&
            existingOrder.metadata !== null &&
            !Array.isArray(existingOrder.metadata)
              ? (existingOrder.metadata as Record<string, unknown>)
              : {};
          const existingAgeMs = existingOrder.created_at
            ? Date.now() - new Date(existingOrder.created_at).getTime()
            : 0;
          const isFreshPending = existingAgeMs < 12 * 60_000;
          const fingerprintMatches =
            !existingMeta['checkout_fingerprint'] ||
            existingMeta['checkout_fingerprint'] === checkoutFingerprint;

          // Reuse existing fresh unpaid Razorpay order ONLY if payment method & cart still match
          if (
            orderData.paymentMethod === 'razorpay' &&
            existingOrder.payment_method === 'razorpay' &&
            existingOrder.payment_id &&
            existingOrder.payment_status === 'pending' &&
            isFreshPending &&
            fingerprintMatches
          ) {
            return {
              success: true,
              orderId: existingOrder.id,
              orderNumber: existingOrder.order_number,
              razorpayOrderId: existingOrder.payment_id,
              razorpayKeyId: rzpCfg?.keyId || undefined,
              razorpayMode: rzpCfg?.mode ?? null,
              amountPaise: toPaise(Number(existingOrder.total_amount)),
              currency: existingOrder.currency || 'INR',
              receiptToken: createOrderReceiptToken(existingOrder.id, existingOrder.email),
            };
          }

          // Otherwise user switched payment method (e.g. Razorpay -> COD), changed items/coupon,
          // or reservation is stale: cleanly supersede unpaid pending order and release stock/coupon.
          await supabase
            .from('orders')
            .update({
              status: 'cancelled',
              payment_status: 'failed',
              cancelled_at: new Date().toISOString(),
              cancel_reason: 'Superseded by updated checkout attempt',
              idempotency_key: null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingOrder.id);
          await supabase.rpc('release_order_inventory', { p_order_id: existingOrder.id });
          try {
            await refundLoyaltyPointsForOrderInternal({
              orderId: existingOrder.id,
              reason: 'Superseded by updated checkout attempt',
            });
          } catch {
            // Non-fatal rollback
          }
        }
      }
    }

    // 5. Authoritative Server Price & Active Variant Lookup (NEVER trust client item.price)
    const variantIds = Array.from(new Set(normalizedItems.map((i) => i.variant_id)));
    const { data: dbVariants, error: variantsError } = await supabase
      .from('product_variants')
      .select(`
        id,
        product_id,
        size,
        price,
        inventory_quantity,
        is_active,
        weight_grams,
        color:colors(id, name, hex),
        product:products!product_variants_product_id_fkey(
          id,
          name,
          sku,
          hsn_code,
          gst_slab,
          is_active,
          images:product_images!product_images_product_id_fkey(url, is_primary)
        )
      `)
      .in('id', variantIds);

    if (variantsError || !dbVariants || dbVariants.length === 0) {
      return { success: false, error: 'Could not verify selected garments. Please refresh your bag.' };
    }

    const variantMap = new Map(dbVariants.map((v: any) => [v.id, v]));
    const verifiedItems: Array<{
      product_id: string;
      variant_id: string;
      product_name: string;
      sku: string;
      hsn_code: string | null;
      weight_grams: number | null;
      size: string;
      color: string;
      color_hex: string;
      image: string;
      unitPrice: number;
      quantity: number;
      gstSlab?: number | null;
    }> = [];

    for (const item of normalizedItems) {
      const v: any = variantMap.get(item.variant_id);
      const prod = v?.product;
      if (!v || !v.is_active || !prod || !prod.is_active) {
        return {
          success: false,
          error: `${item.product_name || 'Selected item'} is no longer available.`,
        };
      }
      const availableQty = Number(v.inventory_quantity ?? 0);
      if (availableQty <= 0) {
        return {
          success: false,
          error: `${prod.name} (${v.size || item.size || 'Default'}) is currently out of stock.`,
        };
      }
      if (availableQty < item.quantity) {
        return {
          success: false,
          error: `Only ${availableQty} unit(s) left in stock for ${prod.name} (${v.size || item.size || 'Default'}).`,
        };
      }
      const imagesArr = Array.isArray(prod.images) ? prod.images : [];
      const primaryImg =
        imagesArr.find((img: any) => img?.is_primary)?.url ||
        imagesArr[0]?.url ||
        item.image ||
        '/images/collection-kurtis.jpg';

      verifiedItems.push({
        product_id: prod.id,
        variant_id: v.id,
        product_name: prod.name || item.product_name,
        sku: prod.sku || `AF-${String(v.id).slice(0, 8).toUpperCase()}`,
        hsn_code: prod.hsn_code || null,
        weight_grams: v.weight_grams ? Number(v.weight_grams) : null,
        size: v.size || item.size || 'Free Size',
        color: v.color?.name || item.color || 'Classic',
        color_hex: v.color?.hex || item.color_hex || '#C9A84C',
        image: primaryImg,
        unitPrice: Number(v.price),
        quantity: item.quantity,
        gstSlab: prod.gst_slab,
      });
    }

    // 6. Initial pricing without coupon (coupon discount evaluated atomically via RPC)
    const initialTotals = calculateOrderTotals({
      items: verifiedItems.map((i) => ({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        gstSlab: i.gstSlab,
      })),
      paymentMethod: orderData.paymentMethod,
      giftWrap: orderData.giftWrap,
    });

    const initialOrderStatus = orderData.paymentMethod === 'cod' ? 'confirmed' : 'pending';
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${randomInt(1000, 9999)}`;

    // 7. Create local order row first so atomic reservation RPCs bind to order_id
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: userId,
        email: cleanEmail,
        phone: cleanPhone,
        idempotency_key: cleanIdemKey,
        shipping_address: cleanShipping as unknown as Json,
        billing_address: cleanBilling as unknown as Json,
        payment_method: orderData.paymentMethod,
        payment_status: 'pending',
        status: initialOrderStatus,
        subtotal: initialTotals.subtotal,
        shipping_cost: initialTotals.shippingCost,
        tax_amount: initialTotals.taxAmount,
        discount_amount: 0,
        total_amount: initialTotals.total,
        currency: 'INR',
        notes: orderData.notes ? stripHtmlTags(orderData.notes).slice(0, 500) : null,
        gift_wrap: Boolean(orderData.giftWrap),
        gift_message: orderData.giftMessage ? stripHtmlTags(orderData.giftMessage).slice(0, 300) : null,
        whatsapp_opt_in: orderData.whatsappOptIn !== false,
        metadata: {
          cod_fee: initialTotals.codFee,
          gift_wrap_fee: initialTotals.giftWrapFee,
          included_gst_amount: initialTotals.includedGstAmount,
          gift_wrap: Boolean(orderData.giftWrap),
          checkout_fingerprint: checkoutFingerprint,
        } as unknown as Json,
      })
      .select()
      .single();

    if (orderError || !order) {
      // Handle concurrent double-submit unique constraint race on idempotency_key gracefully
      if (orderError?.code === '23505' && cleanIdemKey) {
        const { data: winner } = await supabase
          .from('orders')
          .select('id, order_number, user_id, email, payment_id, payment_method, status, payment_status, total_amount, currency')
          .eq('idempotency_key', cleanIdemKey)
          .maybeSingle();
        if (
          winner &&
          winner.status !== 'cancelled' &&
          (winner.email.toLowerCase() === cleanEmail ||
            Boolean(userId && winner.user_id && winner.user_id === userId))
        ) {
          return {
            success: true,
            orderId: winner.id,
            orderNumber: winner.order_number,
            razorpayOrderId: winner.payment_id || undefined,
            razorpayKeyId: rzpCfg?.keyId || undefined,
            razorpayMode: rzpCfg?.mode ?? null,
            amountPaise: toPaise(Number(winner.total_amount)),
            currency: winner.currency || 'INR',
            receiptToken: createOrderReceiptToken(winner.id, winner.email),
          };
        }
      }
      console.error('Order creation failed:', orderError);
      return { success: false, error: orderError?.message || 'Failed to create order' };
    }

    let casDecremented: Array<{ variant_id: string; quantity: number; usedReservationTable: boolean }> = [];
    let reservedLoyaltyPoints = 0;

    const cleanupOrder = async (releaseInventoryFirst: boolean) => {
      if (reservedLoyaltyPoints > 0) {
        try {
          await refundLoyaltyPointsForOrderInternal({
            orderId: order.id,
            reason: 'Checkout rollback',
          });
        } catch {
          // Non-fatal rollback
        }
      }
      if (releaseInventoryFirst) {
        let releasedCount = 0;
        try {
          const relRes = await supabase.rpc('release_order_inventory', { p_order_id: order.id });
          releasedCount = Number(relRes?.data ?? 0);
        } catch (relErr) {
          console.error('Cleanup inventory release failed:', relErr);
        }

        if (casDecremented.length > 0 && releasedCount === 0) {
          for (const d of casDecremented) {
            const { data: curr } = await supabase
              .from('product_variants')
              .select('inventory_quantity')
              .eq('id', d.variant_id)
              .maybeSingle();
            if (curr) {
              await supabase
                .from('product_variants')
                .update({
                  inventory_quantity: Number(curr.inventory_quantity ?? 0) + d.quantity,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', d.variant_id);
            }
          }
        }
      }
      await supabase.from('order_items').delete().eq('order_id', order.id);
      await supabase.from('orders').delete().eq('id', order.id);
    };

    // 8. Insert order items with authoritative DB unit prices, SKUs, and GST rates
    const orderItemsPayload = verifiedItems.map((item) => ({
      order_id: order.id,
      product_id: item.product_id,
      variant_id: item.variant_id,
      product_name: item.product_name,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      total_price: item.unitPrice * item.quantity,
      gst_rate: item.gstSlab ?? (item.unitPrice <= PRICING_CONSTANTS.APPAREL_GST_LOW_THRESHOLD ? 5 : 12),
      variant_details: {
        size: item.size,
        color: item.color,
        color_hex: item.color_hex,
        image: item.image,
        sku: item.sku,
        hsn_code: item.hsn_code,
        weight_grams: item.weight_grams,
      } as unknown as Json,
    }));

    const { error: itemsError } = await supabase.from('order_items').insert(orderItemsPayload);
    if (itemsError) {
      await cleanupOrder(false);
      return { success: false, error: itemsError.message || 'Failed to create order items' };
    }

    // 9. Atomic deadlock-free Inventory Reservation RPC (sorted FOR UPDATE)
    const { error: invErr } = await supabase.rpc('reserve_order_inventory', {
      p_order_id: order.id,
      p_items: verifiedItems.map((i) => ({
        variant_id: i.variant_id,
        product_id: i.product_id,
        quantity: i.quantity,
      })) as unknown as Json,
      p_ttl_minutes: 15,
    });

    if (invErr) {
      const msg = invErr.message || '';
      const isBusinessInventoryError =
        msg.includes('INSUFFICIENT_STOCK:') ||
        msg.includes('VARIANT_UNAVAILABLE:') ||
        msg.includes('INVALID_QUANTITY') ||
        msg.includes('INVALID_RESERVATION_PAYLOAD');

      if (isBusinessInventoryError) {
        console.error('[createOrder] reserve_order_inventory RPC failed:', msg);
        await cleanupOrder(false);
        return { success: false, error: formatInventoryRpcError(msg) };
      }

      // Database RPC hit a schema/migration error (e.g., SQLSTATE 42883 max(uuid) on un-migrated DB):
      // execute atomic compare-and-swap (CAS) reservation fallback directly.
      console.warn('[createOrder] reserve_order_inventory RPC unavailable, using CAS fallback:', msg);
      const casRes = await reserveInventoryCasFallback(supabase, order.id, verifiedItems);
      if (!casRes.ok) {
        await cleanupOrder(false);
        return {
          success: false,
          error: casRes.error || 'Selected inventory is currently unavailable. Please review your bag.',
        };
      }
      casDecremented = casRes.decremented;
    }

    // 10. Atomic Coupon Validation & Reservation RPC (NEVER trust client discountAmount)
    let appliedCouponSpec: CouponSpec | null = null;
    if (orderData.coupon?.code?.trim()) {
      const cleanCouponCode = orderData.coupon.code.trim().toUpperCase();

      // Defensive server-side visibility guard before RPC reservation
      const couponQueryBuilder =
        typeof (supabase as any)?.from === 'function'
          ? (supabase as any).from('coupons')
          : null;
      if (couponQueryBuilder && typeof couponQueryBuilder.select === 'function') {
        const { data: rawCouponRow } = await couponQueryBuilder
          .select('*')
          .eq('code', cleanCouponCode)
          .maybeSingle();

        const couponRow = rawCouponRow
          ? hydrateCouponVisibility(rawCouponRow as Record<string, any>, await getCouponVisibilityRegistry())
          : null;

        if (couponRow && normalizeCouponVisibility(couponRow['visibility']) === 'private') {
          const userIdentity = userId
            ? await resolveCouponUserById(
                userId,
                user?.email || cleanEmail,
                (user?.user_metadata?.['full_name'] as string | undefined) || null
              )
            : null;

          if (!isCouponAccessibleToUser(couponRow, userIdentity)) {
            await cleanupOrder(true);
            return {
              success: false,
              error: 'This coupon is private and not available for your account',
            };
          }
        }
      }

      const couponRes = await supabase.rpc('reserve_coupon_for_order', {
        p_code: cleanCouponCode,
        p_order_id: order.id,
        p_subtotal: initialTotals.subtotal,
        p_user_id: userId ?? undefined,
        p_email: cleanEmail,
        p_ttl_minutes: 15,
      });

      if (couponRes.error || !couponRes.data) {
        await cleanupOrder(true);
        return {
          success: false,
          error: formatCouponRpcError(couponRes.error?.message || 'COUPON_INVALID'),
        };
      }

      const cData = couponRes.data as Record<string, any>;
      appliedCouponSpec = {
        code: String(cData['code']),
        type: String(cData['type']),
        value: Number(cData['value'] || 0),
        maxDiscountAmount: cData['discount_amount'] ? Number(cData['discount_amount']) : undefined,
      };
    }

    // 10b. Authoritative Direct Loyalty Point Redemption (1 Loyalty Point = ₹1)
    const preLoyaltyTotals = calculateOrderTotals({
      items: verifiedItems.map((i) => ({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        gstSlab: i.gstSlab,
      })),
      coupon: appliedCouponSpec,
      paymentMethod: orderData.paymentMethod,
      giftWrap: orderData.giftWrap,
    });

    const requestedLoyaltyPoints = Math.max(0, Math.floor(Number(orderData.loyaltyPointsToRedeem || 0)));
    if (requestedLoyaltyPoints > 0) {
      if (!userId) {
        await cleanupOrder(true);
        return {
          success: false,
          error: 'Please sign in to redeem loyalty points at checkout.',
        };
      }
      const reserveLoyaltyRes = await reserveLoyaltyPointsForOrderInternal({
        userId,
        orderId: order.id,
        orderNumber: order.order_number,
        requestedPoints: requestedLoyaltyPoints,
        maxRedeemableInr: preLoyaltyTotals.total,
        paymentMethod: orderData.paymentMethod,
      });
      if (!reserveLoyaltyRes.success) {
        await cleanupOrder(true);
        return {
          success: false,
          error: reserveLoyaltyRes.error || 'Could not redeem loyalty points for this order.',
        };
      }
      reservedLoyaltyPoints = reserveLoyaltyRes.pointsRedeemed;
    }

    // 11. Compute Final Authoritative Totals in rupees & integer paise
    const finalTotals = calculateOrderTotals({
      items: verifiedItems.map((i) => ({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        gstSlab: i.gstSlab,
      })),
      coupon: appliedCouponSpec,
      loyaltyPointsToRedeem: reservedLoyaltyPoints,
      paymentMethod: orderData.paymentMethod,
      giftWrap: orderData.giftWrap,
    });

    const amountPaise = toPaise(finalTotals.total);

    // Enforce COD limit AFTER discount
    if (orderData.paymentMethod === 'cod' && finalTotals.total > PRICING_CONSTANTS.COD_MAX_AMOUNT) {
      await cleanupOrder(true);
      return {
        success: false,
        error: `COD orders cannot exceed ₹${PRICING_CONSTANTS.COD_MAX_AMOUNT.toLocaleString('en-IN')}`,
      };
    }

    // Enforce Razorpay minimum INR amount
    if (orderData.paymentMethod === 'razorpay' && amountPaise < RAZORPAY_MIN_INR_PAISE) {
      await cleanupOrder(true);
      return {
        success: false,
        error: 'Payable order total must be at least ₹1 for online payment.',
      };
    }

    const couponDiscountOnly = Math.max(0, finalTotals.discountAmount - finalTotals.loyaltyDiscountAmount);
    const orderPaymentStatus =
      orderData.paymentMethod === 'cod' && finalTotals.total === 0 && reservedLoyaltyPoints > 0
        ? 'paid'
        : 'pending';

    await supabase
      .from('orders')
      .update({
        payment_status: orderPaymentStatus,
        shipping_cost: finalTotals.shippingCost,
        discount_amount: finalTotals.discountAmount,
        total_amount: finalTotals.total,
        metadata: {
          cod_fee: finalTotals.codFee,
          gift_wrap_fee: finalTotals.giftWrapFee,
          included_gst_amount: finalTotals.includedGstAmount,
          coupon_code: appliedCouponSpec?.code || null,
          coupon_discount_inr: couponDiscountOnly,
          loyalty_points_used: reservedLoyaltyPoints,
          loyalty_discount_inr: finalTotals.loyaltyDiscountAmount,
          gift_wrap: Boolean(orderData.giftWrap),
          amount_paise: amountPaise,
          checkout_fingerprint: checkoutFingerprint,
        } as unknown as Json,
      })
      .eq('id', order.id);

    const receiptToken = createOrderReceiptToken(order.id, cleanEmail);

    // 12. Finalize COD or Initialize Razorpay Order
    if (orderData.paymentMethod === 'cod') {
      await supabase.rpc('confirm_order_inventory', { p_order_id: order.id });
      if (userId) {
        await supabase.from('carts').delete().eq('user_id', userId);
      }
      await sendOrderConfirmedNotification(order.id);
      if (userId && finalTotals.total > 0) {
        try {
          await recordPendingOrderLoyaltyPointsInternal({
            orderId: order.id,
            userId,
            eligibleAmountInr: finalTotals.total,
          });
        } catch {
          // Non-fatal during COD confirmation
        }
      }
      try {
        safeRevalidatePath('/admin/orders');
        safeRevalidatePath('/admin');
        safeRevalidatePath('/account/orders');
        if (reservedLoyaltyPoints > 0) {
          safeRevalidatePath('/account');
          safeRevalidatePath('/account/loyalty');
        }
      } catch {
        // Non-blocking outside request context
      }

      return {
        success: true,
        orderId: order.id,
        orderNumber: order.order_number,
        amountPaise,
        currency: 'INR',
        receiptToken,
      };
    }

    // Razorpay Standard Checkout order creation
    const rzpResult = await createRazorpayGatewayOrder({
      amountPaise,
      currency: 'INR',
      receipt: order.order_number,
      notes: {
        order_id: order.id,
        order_number: order.order_number,
        user_id: userId || 'guest',
      },
    });

    if (!rzpResult.success || !rzpResult.data?.id) {
      console.error('Razorpay order creation failed — releasing reservations & rolling back:', rzpResult.error);
      await cleanupOrder(true);
      return {
        success: false,
        error: rzpResult.error || 'Could not connect to Razorpay payment gateway. Please try again.',
      };
    }

    const razorpayOrderId = rzpResult.data.id;

    const { error: linkErr } = await supabase
      .from('orders')
      .update({
        payment_id: razorpayOrderId,
        metadata: {
          cod_fee: finalTotals.codFee,
          gift_wrap_fee: finalTotals.giftWrapFee,
          included_gst_amount: finalTotals.includedGstAmount,
          coupon_code: appliedCouponSpec?.code || null,
          coupon_discount_inr: couponDiscountOnly,
          loyalty_points_used: reservedLoyaltyPoints,
          loyalty_discount_inr: finalTotals.loyaltyDiscountAmount,
          gift_wrap: Boolean(orderData.giftWrap),
          amount_paise: amountPaise,
          checkout_fingerprint: checkoutFingerprint,
          razorpay_order_id: razorpayOrderId,
          razorpay_mode: rzpResult.mode || rzpCfg?.mode || null,
        } as unknown as Json,
      })
      .eq('id', order.id);

    if (linkErr) {
      // Log linkage failure explicitly for reconciliation rather than silently losing the gateway order ID
      console.error(
        JSON.stringify({
          service: 'checkout',
          event: 'razorpay_order_link_failed',
          orderId: order.id,
          orderNumber: order.order_number,
          razorpayOrderId,
          error: linkErr.message,
        })
      );
      await cleanupOrder(true);
      return {
        success: false,
        error: 'Could not finalize payment session. Please try again.',
      };
    }

    try {
      safeRevalidatePath('/admin/orders');
      safeRevalidatePath('/admin');
      safeRevalidatePath('/account/orders');
    } catch {
      // Non-blocking outside request context
    }

    return {
      success: true,
      orderId: order.id,
      orderNumber: order.order_number,
      razorpayOrderId,
      razorpayKeyId: rzpCfg?.keyId || undefined,
      razorpayMode: rzpResult.mode || rzpCfg?.mode || null,
      amountPaise,
      currency: 'INR',
      receiptToken,
    };
  } catch (error) {
    console.error('Create order error:', error);
    return { success: false, error: 'An unexpected error occurred while creating your order.' };
  }
}

/**
 * Authoritative Server-Side Razorpay Payment Verification
 *
 * 1. Validates field formats and timing-safe HMAC-SHA256 signature (`order_id|payment_id`)
 * 2. Resolves internal order strictly via server-stored `orders.payment_id = razorpayOrderId`
 * 3. Queries Razorpay `GET /v1/payments/{paymentId}` to independently confirm:
 *    - `payment.order_id === razorpayOrderId`
 *    - `payment.currency === 'INR'`
 *    - `payment.amount === toPaise(order.total_amount)`
 *    - `payment.status === 'captured'` (attempts server capture if `'authorized'`)
 * 4. Confirms inventory atomically & dispatches idempotent confirmation email
 */
export async function verifyRazorpayPayment(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): Promise<{
  success: boolean;
  status?: 'paid' | 'pending_capture';
  orderId?: string;
  orderNumber?: string;
  receiptToken?: string;
  error?: string;
}> {
  try {
    const sigCheck = verifyRazorpayCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!sigCheck.valid) {
      return { success: false, error: sigCheck.error || 'Invalid payment signature' };
    }

    const cleanOrderId = razorpayOrderId.trim();
    const cleanPaymentId = razorpayPaymentId.trim();

    const { data: order, error: findError } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, user_id, email, total_amount, currency, metadata, payment_status, status, cancel_reason')
      .eq('payment_id', cleanOrderId)
      .maybeSingle();

    if (findError || !order) {
      return { success: false, error: 'Order not found for this payment session.' };
    }

    if (order.payment_status === 'paid') {
      const existingMeta =
        typeof order.metadata === 'object' && order.metadata !== null && !Array.isArray(order.metadata)
          ? (order.metadata as Record<string, unknown>)
          : {};
      if (existingMeta['razorpay_payment_id'] && existingMeta['razorpay_payment_id'] !== cleanPaymentId) {
        await confirmAndMarkOrderPaid({
          order,
          provider: 'razorpay',
          paymentId: cleanPaymentId,
        });
      }
      return {
        success: true,
        status: 'paid',
        orderId: order.id,
        orderNumber: order.order_number,
        receiptToken: createOrderReceiptToken(order.id, order.email),
      };
    }

    // Authoritative server-to-server check against Razorpay Payments API
    const expectedPaise = toPaise(Number(order.total_amount));
    const gwPaymentRes = await fetchRazorpayPayment(cleanPaymentId);
    if (!gwPaymentRes.success || !gwPaymentRes.data) {
      return {
        success: false,
        error: gwPaymentRes.error || 'Could not confirm payment status with Razorpay. Please wait a moment.',
      };
    }

    let gwPayment = gwPaymentRes.data;

    if (gwPayment.order_id !== cleanOrderId) {
      return { success: false, error: 'Payment does not belong to this Razorpay order.' };
    }

    if ((gwPayment.currency || '').toUpperCase() !== (order.currency || 'INR').toUpperCase()) {
      return { success: false, error: 'Payment currency mismatch.' };
    }

    if (Number(gwPayment.amount) !== expectedPaise) {
      return { success: false, error: 'Payment amount does not match authoritative order total.' };
    }

    // Handle authorized-but-not-yet-captured payments explicitly
    if (gwPayment.status === 'authorized') {
      const capRes = await captureRazorpayPayment({
        paymentId: cleanPaymentId,
        amountPaise: expectedPaise,
        currency: order.currency || 'INR',
      });
      if (capRes.success && capRes.data?.status === 'captured') {
        gwPayment = capRes.data;
      } else {
        const existingMeta =
          typeof order.metadata === 'object' && order.metadata !== null && !Array.isArray(order.metadata)
            ? (order.metadata as Record<string, unknown>)
            : {};
        await supabaseAdmin
          .from('orders')
          .update({
            payment_status: 'authorized',
            metadata: {
              ...existingMeta,
              razorpay_payment_id: cleanPaymentId,
              razorpay_payment_method: gwPayment.method || null,
            } as unknown as Json,
            updated_at: new Date().toISOString(),
          })
          .eq('id', order.id);

        return {
          success: true,
          status: 'pending_capture',
          orderId: order.id,
          orderNumber: order.order_number,
          receiptToken: createOrderReceiptToken(order.id, order.email),
        };
      }
    }

    if (gwPayment.status !== 'captured') {
      return {
        success: false,
        error: `Payment status is "${gwPayment.status}". Order cannot be confirmed until payment is captured.`,
      };
    }

    const confirmRes = await confirmAndMarkOrderPaid({
      order,
      provider: 'razorpay',
      paymentId: cleanPaymentId,
      extraMeta: {
        razorpay_payment_method: gwPayment.method || null,
        razorpay_amount_paise: gwPayment.amount,
      },
    });

    if (confirmRes.stockConflict) {
      return {
        success: false,
        error:
          'An item sold out while your payment was settling. An automatic Razorpay refund has been initiated.',
      };
    }

    return {
      success: true,
      status: 'paid',
      orderId: order.id,
      orderNumber: order.order_number,
      receiptToken: createOrderReceiptToken(order.id, order.email),
    };
  } catch (error) {
    console.error('Verify Razorpay payment error:', error);
    return { success: false, error: 'Payment verification failed' };
  }
}

export async function getOrderById(orderId: string, receiptToken?: string | null) {
  try {
    const userClient = await getSupabaseClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    const adminAuth = user ? await requireAdminRole(OPS_ADMIN_ROLES) : null;

    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select(`
        *,
        order_items (
          *,
          product:products!order_items_product_id_fkey (slug)
        )
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (error || !order) return null;

    const isOwner = Boolean(
      user &&
        ((order.user_id && order.user_id === user.id) ||
          (user.email && order.email.toLowerCase() === user.email.toLowerCase()))
    );
    const hasValidReceiptToken = Boolean(
      receiptToken && verifyOrderReceiptToken(order.id, order.email, receiptToken)
    );

    if (!isOwner && !hasValidReceiptToken && !adminAuth?.authorized) {
      return null;
    }

    let hasExistingAccount = Boolean(order.user_id);
    if (!hasExistingAccount && order.email) {
      try {
        const { data: existingProfile } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .ilike('email', order.email.trim())
          .maybeSingle();
        hasExistingAccount = Boolean(existingProfile?.id);
      } catch {
        hasExistingAccount = false;
      }
    }

    return {
      ...order,
      hasExistingAccount,
    };
  } catch (err) {
    console.error('Failed to get order:', err);
    return null;
  }
}

export async function getUserAddresses(
  userId?: string
): Promise<(Address & { id: string; is_default?: boolean })[]> {
  try {
    const userClient = await getSupabaseClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user || (userId && user.id !== userId)) {
      return [];
    }

    const supabase = supabaseAdmin;
    const { data: profile } = await supabase
      .from('profiles')
      .select('preferences')
      .eq('id', user.id)
      .maybeSingle();

    const prefs =
      profile?.preferences && typeof profile.preferences === 'object'
        ? (profile.preferences as Record<string, any>)
        : {};

    const addresses = Array.isArray(prefs['addresses']) ? prefs['addresses'] : [];
    const { normalizeAddress: norm, toCheckoutAddress } = await import('@/lib/utils/address');
    return addresses.map((raw: any) => ({
      ...toCheckoutAddress(raw),
      id: norm(raw).id || String(raw?.id || ''),
      is_default: Boolean(raw?.is_default ?? raw?.isDefault),
    }));
  } catch (err) {
    console.error('Failed to get user addresses:', err);
    return [];
  }
}

export async function saveAddress(
  userId: string,
  address: Omit<Address, 'id'> & { id?: string; is_default?: boolean }
) {
  try {
    const userClient = await getSupabaseClient();
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user || (userId && user.id !== userId)) {
      return { success: false, error: 'Unauthorized' };
    }

    const supabase = supabaseAdmin;
    const { data: profile } = await supabase
      .from('profiles')
      .select('preferences')
      .eq('id', user.id)
      .maybeSingle();

    const prefs =
      profile?.preferences && typeof profile.preferences === 'object'
        ? (profile.preferences as Record<string, any>)
        : {};

    const existing: any[] = Array.isArray(prefs['addresses']) ? prefs['addresses'] : [];
    const newAddressId =
      address.id || `addr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const { toSavedAddress, toCheckoutAddress } = await import('@/lib/utils/address');
    const unified = toSavedAddress(
      { ...address, id: newAddressId, is_default: address.is_default ?? existing.length === 0 },
      newAddressId
    );
    const checkoutShape = toCheckoutAddress(unified as unknown as Record<string, unknown>);
    const newAddr = {
      ...unified,
      ...checkoutShape,
      id: newAddressId,
      is_default: unified.is_default,
    };

    const updated = [
      newAddr,
      ...existing
        .filter((a) => a.id !== newAddressId)
        .map((a) => (address.is_default ? { ...a, is_default: false } : a)),
    ];

    await supabase
      .from('profiles')
      .update({
        preferences: {
          ...prefs,
          addresses: updated,
        },
      })
      .eq('id', user.id);

    return { success: true, address: newAddr };
  } catch (err: any) {
    console.error('Failed to save address:', err);
    return { success: false, error: err?.message || 'Failed to save address' };
  }
}

export async function convertGuestToAccount({
  orderId,
  email,
  password,
  receiptToken,
}: {
  orderId: string;
  email: string;
  password: string;
  receiptToken?: string | null;
}) {
  try {
    const supabase = supabaseAdmin;
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password || password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters long' };
    }

    const rl = await checkRateLimitAsync(`guest_convert:${orderId}:${cleanEmail}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return { success: false, error: 'Too many activation attempts. Please try again later.' };
    }

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('id, user_id, email')
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr || !order) {
      return { success: false, error: 'Order not found' };
    }

    if (order.user_id) {
      return { success: false, error: 'Order is already linked to an account. Please sign in.' };
    }

    if (order.email.toLowerCase() !== cleanEmail) {
      return { success: false, error: 'Email does not match order email' };
    }

    if (!receiptToken || !verifyOrderReceiptToken(order.id, order.email, receiptToken)) {
      return {
        success: false,
        error: 'Order verification token is missing or expired. Please sign up on /register.',
      };
    }

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (existingProfile) {
      return { success: false, error: 'An account with this email already exists. Please sign in.' };
    }

    const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: { role: 'customer' },
    });

    if (createError) {
      if (createError.message.toLowerCase().includes('already registered')) {
        return { success: false, error: 'An account with this email already exists. Please sign in.' };
      }
      return { success: false, error: createError.message };
    }

    const userId = newUser?.user?.id;
    if (userId) {
      // Link this order AND any prior unlinked guest orders placed with the same email
      await supabase
        .from('orders')
        .update({ user_id: userId })
        .is('user_id', null)
        .ilike('email', cleanEmail);

      await supabase.from('profiles').upsert({
        id: userId,
        email: cleanEmail,
        role: 'customer',
      });

      return { success: true, message: 'Account activated! All orders under your email are now linked to My Orders.' };
    }

    return { success: false, error: 'Could not complete registration' };
  } catch (err: any) {
    console.error('convertGuestToAccount error:', err);
    return { success: false, error: err.message || 'Failed to create account' };
  }
}
