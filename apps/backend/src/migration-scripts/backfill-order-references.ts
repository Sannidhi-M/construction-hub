import { MedusaContainer } from "@medusajs/framework";
import { UpdateOrderDTO } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils";
import { generateOrderReference } from "../lib/order-reference";

/**
 * Gives every order placed before random order numbers existed one of them
 * (src/lib/order-reference.ts), so customers never see the running #1, #2, …
 * New orders get theirs at creation (medusa-config.ts).
 *
 * Only touches orders without one, so it is safe to run again: Medusa
 * remembers migration scripts by file name, which differs between development
 * (.ts) and the production build (.js) — see initial-data-seed.ts.
 */
export default async function backfill_order_references({
  container,
}: {
  container: MedusaContainer;
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const orderModuleService = container.resolve(Modules.ORDER);

  const { data: orders } = await query.graph({
    entity: "order",
    fields: ["id"],
    filters: { custom_display_id: null },
  });

  if (!orders.length) {
    logger.info("Order references: every order already has one.");
    return;
  }

  // custom_display_id isn't in UpdateOrderDTO's type, but the order module
  // writes it like any other column.
  await orderModuleService.updateOrders(
    orders.map((order) => ({
      id: order.id,
      custom_display_id: generateOrderReference(),
    })) as UpdateOrderDTO[]
  );

  logger.info(`Order references: added to ${orders.length} order(s).`);
}
