"use client"

import { useState } from "react"
import { clx } from "@modules/common/components/ui"
import { parseIsoDate, toIsoDate } from "@lib/util/labour-booking"

/**
 * Month calendar for the labour booking form. A native <input type="date">
 * can only limit a min/max date — it can't grey out particular days (weekends
 * here), so the form uses this instead. Days for which `isDisabled` returns
 * true are shown greyed and can't be picked; the parent decides the rules.
 * Weeks start on Monday, so the weekend sits together at the right.
 */

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

// First of the month, as "YYYY-MM-01".
const monthOf = (isoDate: string) => `${isoDate.slice(0, 7)}-01`

const shiftMonth = (month: string, by: number) => {
  const date = parseIsoDate(month)
  date.setMonth(date.getMonth() + by)
  return toIsoDate(date)
}

// The month's days, padded with nulls so day 1 falls under its weekday.
const monthGrid = (month: string): (string | null)[] => {
  const first = parseIsoDate(month)
  const leadingBlanks = (first.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0
  ).getDate()

  const cells: (string | null)[] = Array(leadingBlanks).fill(null)
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(toIsoDate(new Date(first.getFullYear(), first.getMonth(), day)))
  }
  return cells
}

const BookingCalendar = ({
  value,
  onSelect,
  isDisabled,
  minDate,
  maxDate,
  rangeStart,
  rangeEnd,
  "data-testid": dataTestId,
}: {
  value: string
  onSelect: (isoDate: string) => void
  isDisabled: (isoDate: string) => boolean
  // Bounds for month navigation (the earliest/latest pickable dates).
  minDate: string
  maxDate?: string
  // A per-day booking's days, shaded so the customer sees the whole span.
  rangeStart?: string
  rangeEnd?: string
  "data-testid"?: string
}) => {
  const [month, setMonth] = useState(() => monthOf(value || minDate))

  const canGoBack = month > monthOf(minDate)
  const canGoForward = !maxDate || month < monthOf(maxDate)
  const monthLabel = parseIsoDate(month).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  })

  return (
    <div
      className="mt-2 w-full max-w-[18rem] rounded-lg border-2 border-brand-500 bg-white p-3 shadow-lg"
      data-testid={dataTestId}
    >
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
          disabled={!canGoBack}
          aria-label="Previous month"
          className="h-8 w-8 rounded-md hover:bg-gray-100 disabled:opacity-30"
        >
          &lsaquo;
        </button>
        <span className="txt-medium-plus text-ui-fg-base" aria-live="polite">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
          disabled={!canGoForward}
          aria-label="Next month"
          className="h-8 w-8 rounded-md hover:bg-gray-100 disabled:opacity-30"
        >
          &rsaquo;
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className="txt-small text-ui-fg-subtle py-1">
            {label}
          </span>
        ))}
        {monthGrid(month).map((isoDate, index) => {
          if (!isoDate) {
            return <span key={`blank-${index}`} />
          }
          const disabled = isDisabled(isoDate)
          const selected = isoDate === value
          // Disabled days inside the range (a skipped weekend) stay grey.
          const inRange =
            !disabled &&
            !!rangeStart &&
            !!rangeEnd &&
            isoDate >= rangeStart &&
            isoDate <= rangeEnd
          return (
            <button
              key={isoDate}
              type="button"
              onClick={() => onSelect(isoDate)}
              disabled={disabled}
              aria-pressed={selected}
              aria-label={parseIsoDate(isoDate).toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              className={clx("h-8 rounded-md border text-sm transition-colors", {
                "border-brand-500 bg-brand-500 font-semibold text-white": selected,
                "border-brand-200 bg-brand-50 text-brand-700": inRange && !selected,
                "border-gray-300 hover:border-brand-500 hover:bg-brand-50":
                  !selected && !inRange && !disabled,
                "cursor-not-allowed border-transparent bg-gray-50 text-gray-300":
                  disabled,
              })}
            >
              {parseIsoDate(isoDate).getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default BookingCalendar
