# Hotel Rate Comparator

A TypeScript monorepo with a Temporal-powered backend and a Next.js frontend. The frontend demo runs locally without any backend services; the backend source is included for local development and testing.

## Prerequisites

- Node.js 20.9 or later and npm. The frontend's Next.js version requires Node.js 20.9+.
- Temporal CLI is only needed if you want to run the optional backend locally. See the [Temporal CLI installation guide](https://docs.temporal.io/cli).

## Setup

For the frontend demo, install the frontend dependencies:

```sh
cd frontend
npm install
```

To work with the optional backend, install its dependencies too:

```sh
cd backend
npm install
```

## Run the frontend demo

The frontend demo runs locally and does not require the backend or Temporal:

```sh
cd frontend
npm run dev
```

Open the local Next.js address shown in the terminal. The demo has presets and editable supplier prices and response modes.

## Optionally run the backend locally

Start a local Temporal development server in its own terminal:

```sh
temporal server start-dev
```

Then start the backend processes in separate terminals:

```sh
cd backend && npm run dev:suppliers
```

```sh
cd backend && npm run dev:worker
```

```sh
cd backend && npm run dev:server
```

The supplier mock listens on port `4001`; the API listens on port `4000`. The frontend currently uses only its local demo simulator and does not call the backend.

## Frontend demo scenarios

Choose a quick scenario in the page:

- Supplier A cheaper, Supplier B cheaper, or the same price (Supplier A wins).
- Supplier A empty, or both suppliers empty.
- Supplier A returning `null`, timing out after five seconds, or both suppliers failing.

The Supplier A and B sample prices and response modes are editable. Choose **Custom** or edit either supplier to make a custom case. Demo results run entirely in the browser. The Cancel button aborts the current browser request or demo timeout.

## Demo supplier modes

Supplier modes are read by the worker process because that process runs the activities. Set the variables when starting `dev:worker`; restart the worker to change modes.

| Mode | Example worker command | Behavior |
| --- | --- | --- |
| `ok` | `SUPPLIER_A_MODE=ok SUPPLIER_B_MODE=ok npm run dev:worker` | Both suppliers return three deterministic hotels. Supplier B prices have an additional 8-unit offset. |
| `slow` | `SUPPLIER_A_MODE=slow SUPPLIER_B_MODE=ok npm run dev:worker` | Supplier A waits six seconds; its activity request times out and Supplier B can still provide the result. |
| `timeout` | `SUPPLIER_A_MODE=timeout SUPPLIER_B_MODE=ok npm run dev:worker` | Supplier A never responds; the activity's five-second fetch timeout allows Supplier B's result to be used. |
| `empty` | `SUPPLIER_A_MODE=empty SUPPLIER_B_MODE=ok npm run dev:worker` | Supplier A returns no hotels; Supplier B is used. Set both modes to `empty` to get `no_hotels`. |
| `error` | `SUPPLIER_A_MODE=error SUPPLIER_B_MODE=ok npm run dev:worker` | Supplier A returns HTTP 500 and is retried; Supplier B is used. Set both modes to `error` to get an API 502 response. |

`SUPPLIER_BASE_URL` optionally overrides the mock supplier base URL, which defaults to `http://localhost:4001`. Each mode variable also defaults to `ok`.

The mock endpoints can also be called directly:

```sh
curl 'http://localhost:4001/supplierA/hotels?city=Boston&checkIn=2026-12-10&checkOut=2026-12-12&mode=empty'
curl 'http://localhost:4001/supplierB/hotels?city=Boston&checkIn=2026-12-10&checkOut=2026-12-12&mode=error'
```

## Tests and builds

Run backend tests and build:

```sh
cd backend
npm test
npm run build
```

The Jest suite includes Temporal workflow tests using the time-skipping test environment. The test script enables Node's VM modules for Temporal workflow bundling.

Build the frontend:

```sh
cd frontend
npm run build
```

## Project structure

```text
backend/
  src/
    activities/      Supplier fetch activities
    suppliers/       Mock supplier Express API
    workflows/       Search workflow and pure hotel selection logic
    server.ts        Search and cancellation HTTP endpoints
    worker.ts        Temporal worker entry point
    types.ts         Shared backend API types
  tests/             Jest unit, API, activity, and workflow tests
frontend/
  src/
    app/             Next.js App Router page and styles
    api.ts           Local demo supplier simulator
    types.ts         Frontend mirror of backend shared types
```

## Design decisions

- The workflow keeps supplier I/O in activities and invokes both activities in parallel with `Promise.allSettled`.
- Each activity fetch uses a five-second `AbortSignal` timeout. Workflow activity options use a five-second `scheduleToCloseTimeout`, with up to three attempts, a 200 ms initial retry interval, and a backoff coefficient of 1. The schedule-to-close limit covers the activity's total lifetime, including retries.
- If one supplier fails, the other supplier's offers are still considered. If both fail, the workflow raises a non-retryable failure and the API returns HTTP 502. Empty lists are normal results; if both are empty, the workflow returns `{ "status": "no_hotels" }`.
- `selectBest` picks the lowest price and keeps Supplier A on a tie.
- The workflow runs supplier calls in a cancellable scope. The API also exposes a workflow cancellation endpoint for a known workflow ID.

## Known limitations and assumptions

- Supplier responses are deterministic mock data: three hotels per successful response, with prices derived from the city and supplier. Prices have no currency field.
- Search requests are synchronous: the API waits for the workflow result before responding. Although the API has a cancellation endpoint, it does not return the generated workflow ID while a search is running.
- The frontend demo Cancel button aborts the local simulated request. The frontend is not connected to the backend API.
- The optional backend search API is synchronous and waits for the workflow result. Its cancellation endpoint requires a known workflow ID, which is not returned while a search is running.
- The backend uses Temporal's default local connection settings. For local development, start Temporal with `temporal server start-dev`.
