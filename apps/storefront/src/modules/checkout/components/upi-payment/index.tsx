"use client"

import { useEffect, useState } from "react"
import { Button, Heading, Text } from "@modules/common/components/ui"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { convertToLocale } from "@lib/util/money"

const UPI_VPA = process.env.NEXT_PUBLIC_UPI_VPA
const UPI_PAYEE_NAME = process.env.NEXT_PUBLIC_UPI_PAYEE_NAME ?? "Construct Mitra"

type UpiPaymentProps = {
  amount: number
  currencyCode: string
  // Shown to the customer, e.g. "Order #K7M4XQ9P" or "Booking #0FY9W26E".
  referenceLabel: string
  // Used as the UPI intent's transaction note — kept separate from
  // referenceLabel since it shouldn't contain a "#" or other UI formatting.
  transactionNote: string
  alreadyConfirmed?: boolean
  onConfirmPaid: () => Promise<unknown>
  viewHref: string
  viewLabel?: string
}

/**
 * Generic UPI QR screen, shared by both order confirmation (§2.4/§4.2) and
 * labour-booking confirmation — neither is a real payment capture; see each
 * caller's own backend route for why. Shows a QR code plus the UPI ID with a
 * Copy button, on every device.
 *
 * There is deliberately no "Pay via UPI app" (upi://pay link) button: UPI
 * apps block or limit link-started payments to a personal UPI ID (Google Pay
 * fails them with a misleading "exceeded the bank limit" error), and iPhones
 * hand the link to one app with no chooser. A payment the customer starts
 * themselves — scanning the QR (from another phone, or a screenshot via the
 * app's "scan from gallery") or paying the copied UPI ID — goes through.
 * Revisit once payments go to a merchant UPI ID or a payment gateway.
 *
 * "I've Paid" is a self-reported hint only (see each caller's backend
 * route) — it never captures a payment. Once clicked (now or on a prior
 * visit, via `alreadyConfirmed`), this swaps to a "pending verification"
 * message instead of showing the QR/button again.
 */
const UpiPayment = ({
  amount,
  currencyCode,
  referenceLabel,
  transactionNote,
  alreadyConfirmed = false,
  onConfirmPaid,
  viewHref,
  viewLabel = "View Order",
}: UpiPaymentProps) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle"
  )
  const [confirmed, setConfirmed] = useState(alreadyConfirmed)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upiUri = UPI_VPA
    ? `upi://pay?pa=${encodeURIComponent(UPI_VPA)}&pn=${encodeURIComponent(
        UPI_PAYEE_NAME
      )}&am=${amount}&cu=INR&tn=${encodeURIComponent(transactionNote)}`
    : null

  useEffect(() => {
    if (!upiUri || confirmed) {
      return
    }

    let cancelled = false

    import("qrcode").then(({ default: QRCode }) => {
      QRCode.toDataURL(upiUri, { width: 240, margin: 1 }).then((url) => {
        if (!cancelled) {
          setQrDataUrl(url)
        }
      })
    })

    return () => {
      cancelled = true
    }
  }, [upiUri, confirmed])

  // Reset the "Copied" label after a moment so a second tap shows feedback too.
  useEffect(() => {
    if (copyStatus !== "copied") {
      return
    }
    const timer = window.setTimeout(() => setCopyStatus("idle"), 2000)
    return () => window.clearTimeout(timer)
  }, [copyStatus])

  if (!upiUri || !UPI_VPA) {
    return null
  }

  const handleCopyVpa = async () => {
    try {
      // Needs a secure context (https or localhost); throws otherwise or if
      // the browser denies clipboard access.
      await navigator.clipboard.writeText(UPI_VPA)
      setCopyStatus("copied")
    } catch {
      setCopyStatus("failed")
    }
  }

  const handleConfirmPaid = async () => {
    setError(null)
    setConfirming(true)
    try {
      await onConfirmPaid()
      setConfirmed(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setConfirming(false)
    }
  }

  if (confirmed) {
    return (
      <div
        className="rounded-lg border border-gray-200 bg-gray-50 p-6 text-center"
        data-testid="payment-verification-pending"
      >
        <Heading level="h2" className="text-2xl-regular mb-2 text-gray-900">
          Payment Verification Pending
        </Heading>
        <Text className="text-gray-600 mb-4">
          We&apos;ve received your request and are verifying your UPI payment.
        </Text>
        <Text className="text-gray-900 mb-1">
          <span className="font-semibold">{referenceLabel}</span>
        </Text>
        <Text className="text-gray-900 mb-6">
          Amount:{" "}
          <span className="font-semibold">
            {convertToLocale({ amount, currency_code: currencyCode })}
          </span>
        </Text>
        <Text className="text-gray-600 mb-6">
          You can safely leave this page. We&apos;ll update your status once
          payment is verified.
        </Text>
        <LocalizedClientLink href={viewHref}>
          <Button variant="secondary">{viewLabel}</Button>
        </LocalizedClientLink>
      </div>
    )
  }

  return (
    <div
      className="rounded-lg border border-gray-200 p-6 flex flex-col items-center text-center"
      data-testid="upi-payment-container"
    >
      <Text className="text-gray-600 mb-1">
        <span className="font-semibold">{referenceLabel}</span>
      </Text>
      <Heading level="h2" className="text-xl-semi mb-1 text-gray-900">
        Amount to Pay
      </Heading>
      <Text className="text-3xl font-bold text-gray-900 mb-6" data-testid="upi-amount">
        {convertToLocale({ amount, currency_code: currencyCode })}
      </Text>

      <Text className="txt-medium-plus text-gray-900 mb-4">Pay using UPI</Text>

      {qrDataUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qrDataUrl}
          alt="Scan this QR code with a UPI app to pay"
          data-testid="upi-qr-code"
          width={240}
          height={240}
        />
      )}
      <Text className="text-gray-600 text-small-regular mt-2 mb-6">
        Scan with any UPI app. On this phone? Take a screenshot and open it
        from your UPI app&apos;s scanner (&quot;scan from gallery&quot;).
      </Text>

      <Text className="text-gray-600 text-small-regular mb-2">
        Or pay to this UPI ID
      </Text>
      {/* Stacked on phones so the UPI ID gets the full width and stays on one
          line; side by side from `xsmall` up, where there's room. */}
      <div className="flex w-full max-w-sm flex-col items-center gap-2 rounded-md border border-gray-200 px-3 py-3 xsmall:flex-row xsmall:justify-between xsmall:px-4">
        <span
          className="min-w-0 break-all select-all text-small-semi text-gray-900"
          data-testid="upi-vpa"
        >
          {UPI_VPA}
        </span>
        <Button
          variant="secondary"
          size="small"
          className="shrink-0"
          onClick={handleCopyVpa}
          data-testid="upi-copy-vpa-button"
        >
          {copyStatus === "copied" ? "Copied" : "Copy"}
        </Button>
      </div>
      {copyStatus === "failed" && (
        <Text className="text-rose-500 text-small-regular mt-2">
          Couldn&apos;t copy. Press and hold the UPI ID to copy it.
        </Text>
      )}

      <Text className="text-gray-600 text-small-regular mt-4 mb-6">
        Pay exactly{" "}
        <span className="font-semibold">
          {convertToLocale({ amount, currency_code: currencyCode })}
        </span>{" "}
        and add <span className="font-semibold">{referenceLabel}</span> in the
        payment note.
      </Text>

      <Button
        onClick={handleConfirmPaid}
        isLoading={confirming}
        data-testid="confirm-paid-button"
      >
        I&apos;ve Paid
      </Button>
      {error && (
        <Text className="text-rose-500 text-small-regular mt-2">{error}</Text>
      )}
    </div>
  )
}

export default UpiPayment
