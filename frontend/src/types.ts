export interface SearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
}

export interface SupplierHotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface BestHotel extends SupplierHotel {
  supplier: "A" | "B";
}

export type SearchResult =
  | { status: "ok"; hotel: BestHotel }
  | { status: "no_hotels" };
