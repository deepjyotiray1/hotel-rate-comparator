import { describe, expect, it } from "@jest/globals";
import { selectBest } from "../src/workflows/selectBest";

describe("selectBest", () => {
  it("selects the cheapest hotel from Supplier A when it is cheaper", () => {
    expect(
      selectBest(
        [
          { hotelId: "a1", name: "A One", price: 140 },
          { hotelId: "a2", name: "A Two", price: 80 }
        ],
        [
          { hotelId: "b1", name: "B One", price: 95 },
          { hotelId: "b2", name: "B Two", price: 110 }
        ]
      )
    ).toEqual({ hotelId: "a2", name: "A Two", price: 80, supplier: "A" });
  });

  it("selects the cheapest hotel from Supplier B when it is cheaper", () => {
    expect(
      selectBest(
        [
          { hotelId: "a1", name: "A One", price: 85 },
          { hotelId: "a2", name: "A Two", price: 120 }
        ],
        [
          { hotelId: "b1", name: "B One", price: 70 },
          { hotelId: "b2", name: "B Two", price: 100 }
        ]
      )
    ).toEqual({ hotelId: "b1", name: "B One", price: 70, supplier: "B" });
  });

  it("prefers Supplier A when the cheapest prices tie", () => {
    expect(
      selectBest(
        [{ hotelId: "a1", name: "A One", price: 95 }],
        [{ hotelId: "b1", name: "B One", price: 95 }]
      )
    ).toEqual({ hotelId: "a1", name: "A One", price: 95, supplier: "A" });
  });

  it("selects from Supplier B when Supplier A is empty", () => {
    expect(selectBest([], [{ hotelId: "b1", name: "B One", price: 70 }])).toEqual({
      hotelId: "b1",
      name: "B One",
      price: 70,
      supplier: "B"
    });
  });

  it("selects from Supplier A when Supplier B is empty", () => {
    expect(selectBest([{ hotelId: "a1", name: "A One", price: 80 }], [])).toEqual({
      hotelId: "a1",
      name: "A One",
      price: 80,
      supplier: "A"
    });
  });

  it("returns null when both suppliers are empty", () => {
    expect(selectBest([], [])).toBeNull();
  });
});
