import { randomInt } from "crypto"

/**
 * The order number customers see, e.g. "K7M4XQ9P". Stored as Medusa's own
 * `order.custom_display_id` (set at creation by the order module's
 * `generateCustomDisplayId` option in medusa-config.ts), which the store API
 * returns and the Admin order search matches.
 *
 * Why not Medusa's `display_id` (#1, #2, …): a running count tells anyone how
 * many orders the shop has taken. `display_id` still exists and the Admin
 * still shows it; it's just never shown to customers.
 *
 * Random, not derived from the order id: the id doesn't exist yet when this
 * runs. 31^8 (about 850 billion) possible values; the database has a unique
 * index on custom_display_id, so a clash would fail that one order rather than
 * give two orders the same number.
 */

// No 0/O, 1/I/L: customers read this out over the phone or type it into a
// UPI payment note.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
const LENGTH = 8

export const generateOrderReference = (): string => {
  let reference = ""
  for (let i = 0; i < LENGTH; i++) {
    reference += ALPHABET[randomInt(ALPHABET.length)]
  }
  return reference
}
