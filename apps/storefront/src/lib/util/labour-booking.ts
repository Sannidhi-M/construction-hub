import type { LabourBooking } from "@lib/data/labour-bookings"

/**
 * Customer-facing presentation helpers for a labour booking, shared by the
 * post-booking confirmation page and the account's "My Orders & Requests" → Labour
 * card/detail views, so the same booking never shows a different status
 * color, schedule string or total depending on which page it's on (same
 * reasoning as order-status.ts's shared STATUS_BADGE_COLOR for Materials).
 */

export type BookingStatus = LabourBooking["status"]

// Larger jobs are arranged by phone. Keep in step with the backend's
// MAX_WORKERS_PER_BOOKING (scripts/check-synced-lists.js checks it).
export const MAX_WORKERS_PER_BOOKING = 20

// Booking-calendar rules. The backend enforces the same ones
// (create-labour-booking.ts); these only shape what the form offers. Keep the
// numbers in step (scripts/check-synced-lists.js checks them).
// Workers aren't sent on Saturdays or Sundays. A per-day booking may run
// across a weekend (Friday to next Thursday), but the weekend isn't worked or
// charged: it is at most MAX_BOOKING_DAYS working days.
export const MAX_BOOKING_DAYS = 5
// Per-hour start and end times are offered on the half hour.
export const BOOKING_SLOT_MINUTES = 30

// "2026-12-07" -> a local Date at midnight, and back. Booking dates are plain
// calendar days, never instants, so they're handled in local time.
export const parseIsoDate = (isoDate: string) => new Date(`${isoDate}T00:00:00`)

export const toIsoDate = (date: Date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export const addDays = (isoDate: string, days: number) => {
  const date = parseIsoDate(isoDate)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export const isWeekend = (isoDate: string) => {
  const day = parseIsoDate(isoDate).getDay()
  return day === 0 || day === 6
}

// The date itself, or the Monday after it if it falls on a weekend.
export const nextWorkingDay = (isoDate: string) => {
  let date = isoDate
  while (isWeekend(date)) {
    date = addDays(date, 1)
  }
  return date
}

// Weekdays from `startDate` to `endDate`, both included.
export const countWorkingDays = (startDate: string, endDate: string) => {
  let count = 0
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
    if (!isWeekend(date)) count += 1
  }
  return count
}

export const spansWeekend = (startDate: string, endDate: string) => {
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
    if (isWeekend(date)) return true
  }
  return false
}

// The last end date a per-day booking starting on `startDate` may have: its
// MAX_BOOKING_DAYS-th working day (Friday -> next Thursday).
export const latestBookingEndDate = (startDate: string) => {
  let date = nextWorkingDay(startDate)
  for (let worked = 1; worked < MAX_BOOKING_DAYS; worked++) {
    date = nextWorkingDay(addDays(date, 1))
  }
  return date
}

export const BOOKING_STATUS_COLOR: Record<
  BookingStatus,
  "orange" | "blue" | "green" | "red"
> = {
  requested: "orange",
  confirmed: "blue",
  completed: "green",
  cancelled: "red",
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  requested: "Requested",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
}

// The happy-path lifecycle, in order — "cancelled" is deliberately not a
// step: it's a terminal exit from any point, not a stage after "completed".
export const BOOKING_STEPS = [
  "requested",
  "confirmed",
  "completed",
] as const satisfies readonly BookingStatus[]

export type BookingStep = (typeof BOOKING_STEPS)[number]

export const bookingNumber = (booking: Pick<LabourBooking, "id">) =>
  booking.id.slice(-8).toUpperCase()

// "17:00" -> "5:00 PM" — the booking form shows 12-hour labels, so the
// stored 24-hour value is converted back for display.
const formatTime = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number)
  const period = hours >= 12 ? "PM" : "AM"
  const hours12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`
}

const formatHours = (hours: number) => {
  const rounded = Math.round(hours * 100) / 100
  const label = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${label} hour${rounded === 1 ? "" : "s"}`
}

export const bookingDayCount = (
  booking: Pick<LabourBooking, "rate_type" | "start_date" | "end_date">
) => {
  if (booking.rate_type !== "day" || !booking.start_date || !booking.end_date) {
    return 1
  }
  // Saturdays and Sundays inside the range aren't worked or charged. (At
  // least 1, for any booking made before weekends were excluded.)
  return Math.max(1, countWorkingDays(booking.start_date, booking.end_date))
}

export const formatBookingSchedule = (
  booking: Pick<
    LabourBooking,
    | "rate_type"
    | "start_date"
    | "end_date"
    | "scheduled_time"
    | "duration_hours"
  >
) => {
  if (!booking.start_date) {
    return ""
  }

  const start = parseIsoDate(booking.start_date).toDateString()

  if (booking.rate_type === "day") {
    if (!booking.end_date || booking.end_date === booking.start_date) {
      return start
    }
    const range = `${start} → ${parseIsoDate(booking.end_date).toDateString()}`
    return spansWeekend(booking.start_date, booking.end_date)
      ? `${range} (Sat/Sun off)`
      : range
  }

  const time = booking.scheduled_time ? ` at ${formatTime(booking.scheduled_time)}` : ""
  const duration = booking.duration_hours ? ` (${formatHours(booking.duration_hours)})` : ""
  return `${start}${time}${duration}`
}

// Not stored on the booking — an estimate, since the final price is agreed
// by phone (see ARCHITECTURE.md §2.10).
export const estimateBookingTotal = (
  booking: Pick<
    LabourBooking,
    | "rate_type"
    | "rate_amount"
    | "num_workers"
    | "start_date"
    | "end_date"
    | "duration_hours"
  >
) =>
  booking.rate_amount *
  (booking.rate_type === "day"
    ? bookingDayCount(booking)
    : booking.duration_hours ?? 1) *
  booking.num_workers

// A cancelled booking never needs paying, so it's never "awaiting payment"
// regardless of method — same as a cancelled Materials order.
export const isBookingAwaitingPayment = (
  booking: Pick<LabourBooking, "payment_method" | "payment_received" | "status">
) =>
  booking.payment_method === "upi" &&
  !booking.payment_received &&
  booking.status !== "cancelled"

export const getBookingPaymentLabel = (
  booking: Pick<
    LabourBooking,
    "payment_method" | "payment_received" | "payment_customer_confirmed"
  >
) => {
  if (booking.payment_received) {
    return "Paid"
  }
  if (booking.payment_method === "cod") {
    return "Pay in cash"
  }
  return booking.payment_customer_confirmed
    ? "Payment verification pending"
    : "Payment pending"
}
