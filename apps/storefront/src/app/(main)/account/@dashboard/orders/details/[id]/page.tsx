import { retrieveOrder, retrieveOrderCheckoutMetadata } from "@lib/data/orders"
import { orderNumber } from "@lib/util/order-status"
import OrderDetailsTemplate from "@modules/order/templates/order-details-template"
import { Metadata } from "next"
import { notFound } from "next/navigation"

type Props = {
  params: Promise<{ id: string }>
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const order = await retrieveOrder(params.id).catch(() => null)

  if (!order) {
    notFound()
  }

  return {
    title: `Order #${orderNumber(order)}`,
    description: `View your order`,
  }
}

export default async function OrderDetailPage(props: Props) {
  const params = await props.params
  const order = await retrieveOrder(params.id).catch(() => null)

  if (!order) {
    notFound()
  }

  const checkoutMetadata = await retrieveOrderCheckoutMetadata(order.id)

  return (
    <OrderDetailsTemplate
      order={order}
      alreadyConfirmed={checkoutMetadata.paymentCustomerConfirmed}
      paymentMethod={checkoutMetadata.paymentMethod}
      requestedDeliveryDate={checkoutMetadata.requestedDeliveryDate}
    />
  )
}
