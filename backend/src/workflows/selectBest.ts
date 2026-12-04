import type { BestHotel, SupplierHotel } from "../types";

export const selectBest = (
  aHotels: SupplierHotel[],
  bHotels: SupplierHotel[]
): BestHotel | null => {
  let best: BestHotel | null = null;

  for (const [supplier, hotels] of [
    ["A", aHotels],
    ["B", bHotels]
  ] as const) {
    for (const hotel of hotels) {
      if (best === null || hotel.price < best.price) {
        best = { ...hotel, supplier };
      }
    }
  }

  return best;
};
