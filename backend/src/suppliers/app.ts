import express, { type RequestHandler } from "express";
import type { SupplierHotel } from "../types";

type Supplier = "A" | "B";
type SupplierMode = "ok" | "slow" | "timeout" | "empty" | "error";

const supplierModes: SupplierMode[] = ["ok", "slow", "timeout", "empty", "error"];
const priceOffsets = [0, 18, 37];

const getQueryString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const isSupplierMode = (value: string): value is SupplierMode =>
  supplierModes.some((mode) => mode === value);

const getCitySeed = (city: string): number =>
  Array.from(city.toLowerCase()).reduce(
    (seed, character) => (seed * 31 + character.charCodeAt(0)) % 1000,
    0
  );

const createHotels = (city: string, supplier: Supplier): SupplierHotel[] => {
  const normalizedCity = city.trim();
  const citySlug =
    normalizedCity.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "city";
  const basePrice = 70 + (getCitySeed(normalizedCity) % 80) + (supplier === "B" ? 8 : 0);
  const names = [
    `${normalizedCity} Plaza Hotel`,
    `${normalizedCity} Garden Inn`,
    `${normalizedCity} Riverside Suites`
  ];

  return names.map((name, index) => ({
    hotelId: `supplier-${supplier.toLowerCase()}-${citySlug}-${index + 1}`,
    name,
    price: basePrice + priceOffsets[index]
  }));
};

const createSupplierHandler = (supplier: Supplier): RequestHandler => async (req, res) => {
  const city = getQueryString(req.query.city);
  const checkIn = getQueryString(req.query.checkIn);
  const checkOut = getQueryString(req.query.checkOut);

  if (!city?.trim() || !checkIn || !checkOut) {
    res.status(400).json({ error: "city, checkIn, and checkOut are required" });
    return;
  }

  const rawMode = req.query.mode;
  const modeValue = rawMode === undefined ? "ok" : getQueryString(rawMode);

  if (!modeValue || !isSupplierMode(modeValue)) {
    res.status(400).json({ error: "mode must be ok, slow, timeout, empty, or error" });
    return;
  }

  if (modeValue === "error") {
    res.status(500).json({ error: `Supplier ${supplier} failed` });
    return;
  }

  if (modeValue === "empty") {
    res.json([]);
    return;
  }

  if (modeValue === "timeout") {
    return;
  }

  if (modeValue === "slow") {
    await new Promise<void>((resolve) => setTimeout(resolve, 6000));
  }

  res.json(createHotels(city, supplier));
};

export const app = express();

app.get("/supplierA/hotels", createSupplierHandler("A"));
app.get("/supplierB/hotels", createSupplierHandler("B"));
