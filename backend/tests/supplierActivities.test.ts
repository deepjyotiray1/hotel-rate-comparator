import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { activities } from "../src/activities/suppliers";
import type { SearchInput, SupplierHotel } from "../src/types";

const input: SearchInput = {
  city: "Boston",
  checkIn: "2026-12-10",
  checkOut: "2026-12-12"
};

const hotels: SupplierHotel[] = [
  { hotelId: "a1", name: "Boston Plaza Hotel", price: 120 }
];

const originalEnvironment = {
  baseUrl: process.env.SUPPLIER_BASE_URL,
  supplierAMode: process.env.SUPPLIER_A_MODE,
  supplierBMode: process.env.SUPPLIER_B_MODE
};

describe("supplier activities", () => {
  beforeEach(() => {
    process.env.SUPPLIER_BASE_URL = "http://supplier.test/";
    process.env.SUPPLIER_A_MODE = "empty";
    process.env.SUPPLIER_B_MODE = "slow";
  });

  afterEach(() => {
    jest.restoreAllMocks();

    if (originalEnvironment.baseUrl === undefined) {
      delete process.env.SUPPLIER_BASE_URL;
    } else {
      process.env.SUPPLIER_BASE_URL = originalEnvironment.baseUrl;
    }

    if (originalEnvironment.supplierAMode === undefined) {
      delete process.env.SUPPLIER_A_MODE;
    } else {
      process.env.SUPPLIER_A_MODE = originalEnvironment.supplierAMode;
    }

    if (originalEnvironment.supplierBMode === undefined) {
      delete process.env.SUPPLIER_B_MODE;
    } else {
      process.env.SUPPLIER_B_MODE = originalEnvironment.supplierBMode;
    }
  });

  it("requests Supplier A using its configured mode and an abort signal", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(hotels), { status: 200 }));

    await expect(activities.fetchSupplierA(input)).resolves.toEqual(hotels);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://supplier.test/supplierA/hotels?city=Boston&checkIn=2026-12-10&checkOut=2026-12-12&mode=empty",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("requests Supplier B using its configured mode", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(hotels), { status: 200 }));

    await expect(activities.fetchSupplierB(input)).resolves.toEqual(hotels);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://supplier.test/supplierB/hotels?city=Boston&checkIn=2026-12-10&checkOut=2026-12-12&mode=slow",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("throws when the supplier responds with a non-2xx status", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 500 }));

    await expect(activities.fetchSupplierA(input)).rejects.toThrow(
      "Supplier A request failed with status 500"
    );
  });

  it("propagates network errors", async () => {
    const networkError = new TypeError("fetch failed");
    jest.spyOn(globalThis, "fetch").mockRejectedValue(networkError);

    await expect(activities.fetchSupplierB(input)).rejects.toBe(networkError);
  });
});
