"use client"

import { useState } from "react"
import { ShoppingCart } from "@medusajs/icons"
import { HttpTypes } from "@medusajs/types"
import Image from "next/image"
import { addToCart, deleteLineItem, updateLineItem } from "@lib/data/cart"
import { getProductPrice } from "@lib/util/get-product-price"
import {
  CartLine,
  OptionSelection,
  findVariant,
  initialOptionSelection,
  isVariantInStock,
  isVariantPriced,
  optionsAsKeymap,
  sortedOptionValues,
} from "@lib/util/product-variants"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import PlaceholderImage from "@modules/common/icons/placeholder-image"
import { Button, Heading, Text, clx } from "@modules/common/components/ui"
import QuantityStepper from "../quantity-stepper"

/**
 * Generic, reusable product card — takes any single product + region and
 * renders itself from that; nothing here is specific to a particular
 * product or page. Used on the homepage's "Trending Products" row, the
 * full materials catalog grid (`/store`) and related products alike.
 *
 * A product with several variants (steel by diameter, Sand by type and load
 * size) shows each option as chips, so customers see the choice without
 * opening the product. Nothing is picked for them: the price reads "From …"
 * and the button asks for the missing option until every option is chosen,
 * since sizes differ a lot in price and a wrong one is costly to send back.
 * Options with a single value (e.g. "Per Kg") need no choice and aren't shown.
 */
const ShopCard = ({
  product,
  region,
  cartLines,
}: {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  // The customer's cart lines by variant id — so a product already in the
  // cart (e.g. the customer added it, then navigated away and came back)
  // opens on that variant with its quantity stepper, instead of a plain
  // "Add to Cart" button that would add a second, separate line.
  cartLines?: Record<string, CartLine>
}) => {
  const [selection, setSelection] = useState<OptionSelection>(() => {
    const inCart = product.variants?.find((v) => cartLines?.[v.id])
    return inCart
      ? optionsAsKeymap(inCart.options)
      : initialOptionSelection(product)
  })
  const [lines, setLines] = useState<Record<string, CartLine>>(
    cartLines ?? {}
  )
  const [isAdding, setIsAdding] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const variants = product.variants ?? []
  const choosableOptions = (product.options ?? []).filter(
    (option) => (option.values?.length ?? 0) > 1
  )
  const variant = findVariant(product, selection)
  const line = variant ? lines[variant.id] : undefined
  const missingOption = choosableOptions.find(
    (option) => selection[option.id] === undefined
  )

  const { cheapestPrice, variantPrice } = getProductPrice({
    product,
    variantId: variant?.id,
  })
  const pricedVariants = variants.filter(isVariantPriced)
  const pricesDiffer =
    new Set(pricedVariants.map((v) => v.calculated_price?.calculated_amount))
      .size > 1
  // `thumbnail` is only set if an admin explicitly marks one image as the
  // thumbnail in Admin's media uploader — a plain upload only populates
  // `images[]`. Fall back to the first uploaded image either way, same as
  // the PDP's own Thumbnail component already does.
  const imageUrl = product.thumbnail || product.images?.[0]?.url
  // Some products (e.g. Sand) have no price set on any variant yet — real,
  // pre-existing catalog gap, not a bug. Don't offer to add those.
  const canPurchase = pricedVariants.length > 0
  const variantBuyable =
    !!variant && isVariantPriced(variant) && isVariantInStock(variant)

  // A value is offered only if at least one variant with it can be bought;
  // whether the full combination exists is settled on the button.
  const isValueAvailable = (optionId: string, value: string) =>
    variants.some(
      (v) =>
        optionsAsKeymap(v.options)[optionId] === value &&
        isVariantPriced(v) &&
        isVariantInStock(v)
    )

  const selectValue = (optionId: string, value: string) => {
    setError(null)
    setSelection((prev) => ({ ...prev, [optionId]: value }))
  }

  const handleAddToCart = async () => {
    if (!variant?.id) {
      return
    }
    const variantId = variant.id

    setIsAdding(true)
    setError(null)

    try {
      const result = await addToCart({ variantId, quantity: 1 })
      if (result.error) {
        setError(result.error)
        return
      }
      const item = result.cart?.items?.find((i) => i.variant_id === variantId)

      if (item) {
        setLines((prev) => ({
          ...prev,
          [variantId]: { lineItemId: item.id, quantity: item.quantity },
        }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add to cart")
    } finally {
      setIsAdding(false)
    }
  }

  // Quantity stepper: below 1 removes the line, like the product page.
  const commitQuantity = async (nextQuantity: number) => {
    if (!variant?.id || !line || isUpdating || nextQuantity === line.quantity) {
      return
    }
    const variantId = variant.id
    const previous = line

    setIsUpdating(true)
    setError(null)

    try {
      if (nextQuantity < 1) {
        await deleteLineItem(previous.lineItemId)
        setLines(({ [variantId]: _removed, ...rest }) => rest)
        return
      }

      setLines((prev) => ({
        ...prev,
        [variantId]: { ...previous, quantity: nextQuantity },
      }))
      const result = await updateLineItem({
        lineId: previous.lineItemId,
        quantity: nextQuantity,
      })
      if (result.error) {
        setLines((prev) => ({ ...prev, [variantId]: previous }))
        setError(result.error)
      }
    } catch (err) {
      setLines((prev) => ({ ...prev, [variantId]: previous }))
      setError(err instanceof Error ? err.message : "Couldn't update cart")
    } finally {
      setIsUpdating(false)
    }
  }

  const shownPrice = variantPrice ?? cheapestPrice

  return (
    <div className="border border-ui-border-base rounded-lg overflow-hidden flex flex-col hover:shadow-md transition-shadow">
      <LocalizedClientLink href={`/products/${product.handle}`}>
        <div className="relative aspect-[4/3] bg-ui-bg-subtle">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={product.title}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 50vw, 20vw"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <PlaceholderImage size={24} />
            </div>
          )}
        </div>
      </LocalizedClientLink>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <LocalizedClientLink href={`/products/${product.handle}`}>
          <Heading level="h3" className="text-base leading-snug">
            {product.title}
          </Heading>
        </LocalizedClientLink>
        {canPurchase && shownPrice && (
          <Text
            className="text-brand-600 text-lg font-bold"
            data-testid="card-price"
          >
            {!variantPrice && pricesDiffer && (
              <span className="txt-small font-normal text-ui-fg-subtle">
                From{" "}
              </span>
            )}
            {shownPrice.calculated_price}
          </Text>
        )}
        {canPurchase &&
          choosableOptions.map((option) => (
            <div
              key={option.id}
              className="flex flex-col gap-1"
              data-testid="card-option"
            >
              <span className="txt-small text-ui-fg-subtle">
                {option.title}
              </span>
              <div
                className="flex flex-wrap gap-1"
                role="radiogroup"
                aria-label={option.title}
              >
                {sortedOptionValues(option).map((value) => {
                  const selected = selection[option.id] === value
                  const available = isValueAvailable(option.id, value)
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!available || isAdding || isUpdating}
                      onClick={() => selectValue(option.id, value)}
                      className={clx(
                        "min-h-8 rounded-md border px-2 text-xs transition-colors",
                        {
                          "border-brand-500 bg-brand-50 font-semibold text-brand-700":
                            selected,
                          "border-gray-200 bg-white hover:border-gray-400":
                            !selected && available,
                          "border-gray-100 bg-gray-50 text-ui-fg-disabled line-through cursor-not-allowed":
                            !available,
                        }
                      )}
                    >
                      {value}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        {canPurchase ? (
          <div className="mt-auto pt-1">
            {line ? (
              <QuantityStepper
                quantity={line.quantity}
                onChange={commitQuantity}
                disabled={isUpdating}
              />
            ) : (
              <Button
                variant="primary"
                size="small"
                className="w-full"
                isLoading={isAdding}
                disabled={!variantBuyable}
                onClick={handleAddToCart}
              >
                {missingOption ? (
                  `Select ${missingOption.title.toLowerCase()}`
                ) : !variantBuyable ? (
                  "Out of stock"
                ) : (
                  <>
                    <ShoppingCart />
                    Add to Cart
                  </>
                )}
              </Button>
            )}
          </div>
        ) : (
          <Text className="mt-auto txt-small text-ui-fg-muted">
            Currently unavailable
          </Text>
        )}
        {error && <Text className="txt-small text-rose-600">{error}</Text>}
      </div>
    </div>
  )
}

export default ShopCard
