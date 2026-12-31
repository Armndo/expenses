import { describe, expect, it } from "vitest"
import { monthStatus } from "./monthStatus"

const sources = [{ cutoff: null }, { cutoff: 6 }, { cutoff: 15 }, { cutoff: 20, disabled: true }]

describe("monthStatus", () => {
  it("is projected before the month starts", () => {
    expect(monthStatus("2027-01", sources, "2026-12-31")).toBe("projected")
  })

  it("is in progress until the latest cutoff of the enabled sources, in the next month", () => {
    expect(monthStatus("2026-12", sources, "2026-12-01")).toBe("in progress")
    expect(monthStatus("2026-12", sources, "2027-01-15")).toBe("in progress")
    expect(monthStatus("2026-12", sources, "2027-01-16")).toBe("closed")
  })

  it("closes with its last day without cutoffs past it", () => {
    expect(monthStatus("2027-02", [{ cutoff: null }, { cutoff: 0 }], "2027-02-28")).toBe("in progress")
    expect(monthStatus("2027-02", [], "2027-03-01")).toBe("closed")
  })
})
