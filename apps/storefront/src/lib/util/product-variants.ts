import { HttpTypes } from "@medusajs/types"
import { getPricesForVariant } from "./get-product-price"

// Shared by the product page and the product cards, so both pick variants by
// the same rules.

// Option id -> chosen value. Unchosen options are absent (or undefined).
export type OptionSelection = Record<string, string | undefined>

// A variant's line in the customer's cart, if it is already there.
export type CartLine = { lineItemId: string; quantity: number }

export const optionsAsKeymap = (
  variantOptions: HttpTypes.StoreProductVariant["options"]
): Record<string, string> =>
  (variantOptions ?? []).reduce((acc: Record<string, string>, varopt) => {
    if (varopt.option_id) acc[varopt.option_id] = varopt.value
    return acc
  }, {})

// Medusa returns option values in no fixed order (an option shared by several
// products lists them by creation time). Sort numbers by value, so "8 mm"
// comes before "10 mm" and "6-Wheeler Load" before "10-Wheeler Load".
export const sortOptionValues = (values: string[]): string[] =>
  [...values].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
  )

export const sortedOptionValues = (
  option: HttpTypes.StoreProductOption
): string[] => sortOptionValues((option.values ?? []).map((v) => v.value))

// Where a selection starts. A single-variant product starts on its one
// variant. Otherwise, options with only one value (steel's "Pack Size: Per
// Kg") are filled in, and the customer picks the rest — nothing that has a
// real choice is picked for them.
export const initialOptionSelection = (
  product: HttpTypes.StoreProduct
): OptionSelection => {
  if (product.variants?.length === 1) {
    return optionsAsKeymap(product.variants[0].options)
  }

  return (product.options ?? []).reduce((acc: OptionSelection, option) => {
    if (option.values?.length === 1) acc[option.id] = option.values[0].value
    return acc
  }, {})
}

// The variant matching every one of the product's options, if all are chosen.
export const findVariant = (
  product: HttpTypes.StoreProduct,
  selection: OptionSelection
): HttpTypes.StoreProductVariant | undefined =>
  product.variants?.find((variant) => {
    const keymap = optionsAsKeymap(variant.options)
    return (product.options ?? []).every(
      (option) =>
        selection[option.id] !== undefined &&
        keymap[option.id] === selection[option.id]
    )
  })

export const isVariantInStock = (
  variant: HttpTypes.StoreProductVariant
): boolean =>
  !variant.manage_inventory ||
  !!variant.allow_backorder ||
  (variant.inventory_quantity ?? 0) > 0

export const isVariantPriced = (
  variant: HttpTypes.StoreProductVariant
): boolean =>
  !!getPricesForVariant(variant as Parameters<typeof getPricesForVariant>[0])

// The cart's lines by variant id, so a product already in the cart opens on
// its quantity stepper (cards and product page alike).
export const cartLinesByVariant = (
  cart: HttpTypes.StoreCart | null | undefined
): Record<string, CartLine> =>
  Object.fromEntries(
    (cart?.items ?? [])
      .filter((item) => !!item.variant_id)
      .map((item) => [
        item.variant_id as string,
        { lineItemId: item.id, quantity: item.quantity },
      ])
  )
