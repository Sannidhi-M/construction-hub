"use server"

import { sdk } from "@lib/config"
import medusaError from "@lib/util/medusa-error"
import { getAuthHeaders } from "./cookies"
import { attachProductImages, getProductImagesByIds } from "./products"
import { HttpTypes } from "@medusajs/types"

export const retrieveOrder = async (id: string) => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  // Not cached: an order's payment/fulfillment status (§2.7) changes via
  // admin actions (UPI verification, fulfillment updates) that happen
  // entirely outside this Next.js app — there's no webhook or action here
  // to `revalidateTag` on when that happens, unlike the Stripe flow this
  // replaced. A stale cached order would show "Payment Pending" forever,
  // even after the customer refreshes post-verification (confirmed live
  // during Phase 4 testing).
  return sdk.client
    .fetch<HttpTypes.StoreOrderResponse>(`/store/orders/${id}`, {
      method: "GET",
      query: {
        fields:
          "*payment_collections.payments,*items,*items.metadata,*items.variant,*items.product",
      },
      headers,
      cache: "no-store",
    })
    .then(async ({ order }) => {
      if (order.items?.length) {
        order.items = await attachProductImages(order.items)
      }
      return order
    })
    .catch((err) => medusaError(err))
}

export type CheckoutMetadata = {
  paymentCustomerConfirmed: boolean
  paymentMethod?: "upi" | "cod"
  requestedDeliveryDate?: string
}

/**
 * The checkout choices saved on the order (payment method, "I've paid",
 * requested delivery date), from the backend's own
 * /store/orders/:id/checkout-details route. Medusa's single-order route can't
 * return `metadata`, and reading it from the "my orders" list needed an
 * accepted login: without one, a cash-on-delivery order's confirmation page
 * fell back to UPI and showed the QR code. This route works by order id alone,
 * like the order page itself.
 */
export const retrieveOrderCheckoutMetadata = async (id: string) => {
  const empty: CheckoutMetadata = {
    paymentCustomerConfirmed: false,
  }

  return sdk.client
    .fetch<{
      payment_method: "upi" | "cod"
      payment_customer_confirmed: boolean
      requested_delivery_date: string | null
    }>(`/store/orders/${id}/checkout-details`, {
      method: "GET",
      cache: "no-store",
    })
    .then(
      (details): CheckoutMetadata => ({
        paymentCustomerConfirmed: details.payment_customer_confirmed,
        paymentMethod: details.payment_method === "cod" ? "cod" : undefined,
        requestedDeliveryDate: details.requested_delivery_date ?? undefined,
      })
    )
    .catch(() => empty)
}

/**
 * "I've Paid" (§4.2 extension) — the customer self-reports they've sent
 * the UPI payment. Purely a hint surfaced to the admin; it never captures
 * or otherwise advances payment state (see the backend route for why).
 */
export const confirmPaymentSubmitted = async (orderId: string) => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.client
    .fetch(`/store/orders/${orderId}/payment-submitted`, {
      method: "POST",
      headers,
    })
    .catch((err) => medusaError(err))
}

export const listOrders = async (
  limit: number = 10,
  offset: number = 0,
  filters?: Record<string, unknown>
) => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  // Not logged in (or the login has expired): there are no orders to list.
  // The account pages render this even behind the login form, so asking the
  // backend anyway would fail and break the page.
  if (!("authorization" in headers)) {
    return null
  }

  // Not cached — same reasoning as retrieveOrder above: this list's
  // per-order status can change via admin actions this app never sees.
  return sdk.client
    .fetch<HttpTypes.StoreOrderListResponse>(`/store/orders`, {
      method: "GET",
      query: {
        limit,
        offset,
        order: "-created_at",
        fields: "*items,+items.metadata,*items.variant,*items.product",
        ...filters,
      },
      headers,
      cache: "no-store",
    })
    .then(async ({ orders }) => {
      // One batched image lookup across every order's items, rather than
      // one per order.
      const imagesByProductId = await getProductImagesByIds(
        orders
          .flatMap((order) => order.items ?? [])
          .map((item) => item.product_id)
          .filter((v): v is string => !!v)
      )

      return Promise.all(
        orders.map(async (order) => {
          if (order.items?.length) {
            order.items = await attachProductImages(order.items, imagesByProductId)
          }
          return order
        })
      )
    })
    .catch((err) => {
      // A login the backend no longer accepts: same as not logged in.
      if ((err as { status?: number })?.status === 401) {
        return null
      }
      return medusaError(err)
    })
}

export const createTransferRequest = async (
  state: {
    success: boolean
    error: string | null
    order: HttpTypes.StoreOrder | null
  },
  formData: FormData
): Promise<{
  success: boolean
  error: string | null
  order: HttpTypes.StoreOrder | null
}> => {
  const id = formData.get("order_id") as string

  if (!id) {
    return { success: false, error: "Order ID is required", order: null }
  }

  const headers = await getAuthHeaders()

  return await sdk.store.order
    .requestTransfer(
      id,
      {},
      {
        fields: "id, email",
      },
      headers
    )
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}

export const acceptTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders()

  return await sdk.store.order
    .acceptTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}

export const declineTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders()

  return await sdk.store.order
    .declineTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}
