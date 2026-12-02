import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"

/**
 * The checkout choices saved on an order (in `order.metadata`), for the
 * storefront's order pages: whether it's cash on delivery or UPI, whether the
 * customer has marked the UPI payment as sent, and the requested delivery date.
 *
 * Why a route of its own: Medusa's GET /store/orders/:id can't return
 * `metadata` at all (it isn't in that route's allowed fields), so the
 * storefront used to read it from the "my orders" list instead — which needs
 * an accepted login. Without one (expired, or not logged in) the lookup
 * failed, and a cash-on-delivery order's confirmation page fell back to UPI
 * and showed the QR code.
 *
 * Open like GET /store/orders/:id itself: the order id is unguessable, and
 * this returns less than that route does (only these three choices, never
 * contact or address details).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const orderModuleService = req.scope.resolve(Modules.ORDER)

  const order = await orderModuleService
    .retrieveOrder(req.params.id, { select: ["id", "metadata"] })
    .catch(() => {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found.")
    })

  const metadata = order.metadata ?? {}

  res.json({
    payment_method: metadata.payment_method === "cod" ? "cod" : "upi",
    payment_customer_confirmed: !!metadata.payment_customer_confirmed,
    requested_delivery_date:
      typeof metadata.requested_delivery_date === "string"
        ? metadata.requested_delivery_date
        : null,
  })
}
