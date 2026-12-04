import type { SearchInput, SupplierHotel } from "../types";

const requestTimeoutMs = 5000;
const defaultSupplierBaseUrl = "http://localhost:4001";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isSupplierHotel = (value: unknown): value is SupplierHotel => {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.hotelId === "string" &&
    typeof value.name === "string" &&
    typeof value.price === "number" &&
    Number.isFinite(value.price)
  );
};

const isSupplierHotelArray = (value: unknown): value is SupplierHotel[] =>
  Array.isArray(value) && value.every((hotel: unknown) => isSupplierHotel(hotel));

const fetchSupplierHotels = async (
  input: SearchInput,
  supplier: "A" | "B"
): Promise<SupplierHotel[]> => {
  const baseUrl = process.env.SUPPLIER_BASE_URL ?? defaultSupplierBaseUrl;
  const baseUrlWithTrailingSlash = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(`supplier${supplier}/hotels`, baseUrlWithTrailingSlash);
  const modeEnvironmentVariable =
    supplier === "A" ? "SUPPLIER_A_MODE" : "SUPPLIER_B_MODE";
  const mode = process.env[modeEnvironmentVariable] ?? "ok";

  url.searchParams.set("city", input.city);
  url.searchParams.set("checkIn", input.checkIn);
  url.searchParams.set("checkOut", input.checkOut);
  url.searchParams.set("mode", mode);

  const response = await fetch(url.toString(), {
    signal: AbortSignal.timeout(requestTimeoutMs)
  });

  if (!response.ok) {
    throw new Error(`Supplier ${supplier} request failed with status ${response.status}`);
  }

  const hotels: unknown = await response.json();

  if (!isSupplierHotelArray(hotels)) {
    throw new Error(`Supplier ${supplier} returned an invalid hotel list`);
  }

  return hotels;
};

const fetchSupplierA = (input: SearchInput): Promise<SupplierHotel[]> =>
  fetchSupplierHotels(input, "A");

const fetchSupplierB = (input: SearchInput): Promise<SupplierHotel[]> =>
  fetchSupplierHotels(input, "B");

export const activities = {
  fetchSupplierA,
  fetchSupplierB
};
