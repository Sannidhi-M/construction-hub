import "server-only"
import { cookies as nextCookies } from "next/headers"

// How long a customer stays logged in: the login cookie's lifetime. Must
// match the backend's LOGIN_LIFETIME_DAYS (apps/backend/medusa-config.ts),
// which sets how long the login token itself is valid;
// scripts/check-synced-lists.js checks they match.
export const LOGIN_LIFETIME_DAYS = 14

/**
 * Whether a login token is past its expiry. Reads the token's own `exp`
 * claim without verifying it — the backend still verifies every token; this
 * only stops the site from treating an expired login as logged in (it would
 * show the visitor as signed in while every action failed "Unauthorized").
 */
const isTokenExpired = (token: string): boolean => {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8")
    ) as { exp?: number }
    return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()
  } catch {
    // Not a readable JWT: let the backend decide.
    return false
  }
}

export const getAuthHeaders = async (): Promise<
  { authorization: string } | Record<string, never>
> => {
  try {
    const cookies = await nextCookies()
    const token = cookies.get("_medusa_jwt")?.value

    if (!token || isTokenExpired(token)) {
      return {}
    }

    return { authorization: `Bearer ${token}` }
  } catch {
    return {}
  }
}

export const getCacheTag = async (tag: string): Promise<string> => {
  try {
    const cookies = await nextCookies()
    const cacheId = cookies.get("_medusa_cache_id")?.value

    if (!cacheId) {
      return ""
    }

    return `${tag}-${cacheId}`
  } catch {
    return ""
  }
}

export const getCacheOptions = async (
  tag: string
): Promise<{ tags: string[] } | Record<string, never>> => {
  if (typeof window !== "undefined") {
    return {}
  }

  const cacheTag = await getCacheTag(tag)

  if (!cacheTag) {
    return {}
  }

  return { tags: [`${cacheTag}`] }
}

// Catalog data (products, categories, collections, variants) is edited in the
// Admin, which has no way to clear the storefront's cache, and nothing here
// revalidates these tags. Without an expiry, a cached product list never
// refreshes: an Admin price or stock change wouldn't reach the shop until the
// next deploy, while checkout charged the new price. Cached copies expire
// after this long instead.
export const CATALOG_REVALIDATE_SECONDS = 60

export const getCatalogCacheOptions = async (
  tag: string
): Promise<{ tags?: string[]; revalidate: number }> => ({
  ...(await getCacheOptions(tag)),
  revalidate: CATALOG_REVALIDATE_SECONDS,
})

// `sameSite: "lax"` rather than `"strict"`: the customer returns from a
// redirect-based payment method (iDEAL, Bancontact, ...) via a cross-site
// top-level navigation. A "strict" cookie is withheld on that navigation, so
// the storefront would see a logged-out, cartless visitor and render a 404 for
// the checkout page instead of resuming the order. "lax" is sent on top-level
// GET navigations while still blocking cross-site subrequests.
export const setAuthToken = async (token: string) => {
  const cookies = await nextCookies()
  cookies.set("_medusa_jwt", token, {
    maxAge: 60 * 60 * 24 * LOGIN_LIFETIME_DAYS,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
}

export const removeAuthToken = async () => {
  const cookies = await nextCookies()
  cookies.set("_medusa_jwt", "", {
    maxAge: -1,
  })
}

export type PendingCustomer = {
  email: string
  first_name?: string
  last_name?: string
  phone?: string
}

// During the email verification flow the customer record isn't created until
// the customer verifies their email and logs in. We temporarily persist the
// extra signup fields in a cookie so they survive the customer leaving to open
// their inbox, and read them back when creating the customer at login.
export const setPendingCustomer = async (customer: PendingCustomer) => {
  const cookies = await nextCookies()
  cookies.set("_medusa_pending_customer", JSON.stringify(customer), {
    maxAge: 60 * 60 * 24,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  })
}

export const getPendingCustomer = async (): Promise<PendingCustomer | null> => {
  const cookies = await nextCookies()
  const value = cookies.get("_medusa_pending_customer")?.value

  if (!value) {
    return null
  }

  try {
    return JSON.parse(value) as PendingCustomer
  } catch {
    return null
  }
}

export const removePendingCustomer = async () => {
  const cookies = await nextCookies()
  cookies.set("_medusa_pending_customer", "", {
    maxAge: -1,
  })
}

export const getCartId = async () => {
  const cookies = await nextCookies()
  return cookies.get("_medusa_cart_id")?.value
}

// See the note on `setAuthToken`: `sameSite: "lax"` so the cart cookie survives
// the cross-site return navigation from a redirect-based payment method.
//
// Deliberately much shorter-lived than the auth cookie: Medusa treats
// knowing the cart ID as sufficient to read it (no auth required), so this
// cookie is the only thing standing between a shared/returned-to browser and
// whatever PII (shipping address, email, phone) was last saved to that cart
// — including residue from a session that was authenticated at the time but
// isn't anymore. A short window limits how long that stays reachable, while
// still covering same-day shopping across tab closes.
export const setCartId = async (cartId: string) => {
  const cookies = await nextCookies()
  cookies.set("_medusa_cart_id", cartId, {
    maxAge: 60 * 60 * 24,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
}

export const removeCartId = async () => {
  const cookies = await nextCookies()
  cookies.set("_medusa_cart_id", "", {
    maxAge: -1,
  })
}
