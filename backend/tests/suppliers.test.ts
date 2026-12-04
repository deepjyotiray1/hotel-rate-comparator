import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import { app } from "../src/suppliers/app";
import type { SupplierHotel } from "../src/types";

const query = {
  city: "London",
  checkIn: "2026-12-10",
  checkOut: "2026-12-12"
};

describe("supplier hotel endpoints", () => {
  it("returns deterministic hotel data by city and supplier", async () => {
    const first = await request(app).get("/supplierA/hotels").query(query).expect(200);
    const second = await request(app).get("/supplierA/hotels").query(query).expect(200);
    const supplierB = await request(app).get("/supplierB/hotels").query(query).expect(200);
    const hotels = first.body as SupplierHotel[];

    expect(hotels).toHaveLength(3);
    expect(hotels).toEqual(second.body);
    expect(hotels[0]).toEqual({
      hotelId: "supplier-a-london-1",
      name: "London Plaza Hotel",
      price: expect.any(Number)
    });
    expect(hotels.map((hotel) => hotel.price)).not.toEqual(
      (supplierB.body as SupplierHotel[]).map((hotel) => hotel.price)
    );
  });

  it("returns an empty list in empty mode", async () => {
    await request(app)
      .get("/supplierA/hotels")
      .query({ ...query, mode: "empty" })
      .expect(200, []);
  });

  it("returns HTTP 500 in error mode", async () => {
    await request(app)
      .get("/supplierB/hotels")
      .query({ ...query, mode: "error" })
      .expect(500, { error: "Supplier B failed" });
  });

  it("waits six seconds in slow mode before returning hotels", async () => {
    const startedAt = Date.now();
    const response = await request(app)
      .get("/supplierA/hotels")
      .query({ ...query, mode: "slow" })
      .expect(200);

    expect(response.body).toHaveLength(3);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(5900);
  }, 10_000);

  it("does not respond in timeout mode", async () => {
    await expect(
      request(app)
        .get("/supplierB/hotels")
        .query({ ...query, mode: "timeout" })
        .timeout({ response: 100, deadline: 200 })
    ).rejects.toThrow();
  });
});
