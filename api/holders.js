
// DIAMOND BOY - SOLSCAN HOLDERS API
// Vercel Serverless Function
// API key must remain private in Vercel Environment Variables.

const SOLSCAN_ENDPOINT =
  "https://pro-api.solscan.io/v2.0/token/holders";

const PAGE_SIZE = 100;

function json(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "s-maxage=60, stale-while-revalidate=300"
  );
  return res.status(status).json(body);
}

function validSolanaAddress(value) {
  return typeof value === "string" &&
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

function formatRawAmount(raw, decimals) {
  const value = BigInt(String(raw || "0"));
  const d = Math.max(0, Math.min(18, Number(decimals) || 0));

  if (d === 0) return value.toString();

  const base = 10n ** BigInt(d);
  const whole = value / base;
  const fraction = (value % base)
    .toString()
    .padStart(d, "0")
    .replace(/0+$/, "");

  return fraction
    ? `${whole}.${fraction}`
    : whole.toString();
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, {
      error: "Method not allowed."
    });
  }

  const mint = process.env.DIAMOND_BOY_MINT_ADDRESS;
  const apiKey = process.env.SOLSCAN_API_KEY;

  // Token has not launched yet.
  if (!mint) {
    return json(res, 200, {
      status: "not_configured",
      message: "Diamond Boy token has not been launched yet.",
      holders: [],
      totalHolders: null,
      updatedAt: null
    });
  }

  if (!validSolanaAddress(mint)) {
    return json(res, 500, {
      status: "configuration_error",
      error: "Invalid Solana mint address."
    });
  }

  if (!apiKey) {
    return json(res, 503, {
      status: "configuration_error",
      error: "Solscan API credentials are not configured."
    });
  }

  try {
    const url = new URL(SOLSCAN_ENDPOINT);

    url.searchParams.set("address", mint);
    url.searchParams.set("page", "1");
    url.searchParams.set("page_size", String(PAGE_SIZE));

    const upstream = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "accept": "application/json",
        "token": apiKey
      }
    });

    if (!upstream.ok) {
      return json(res, 502, {
        status: "upstream_error",
        error: "Solscan holder data is temporarily unavailable."
      });
    }

    const payload = await upstream.json();

    if (payload?.success !== true || !payload?.data) {
      return json(res, 502, {
        status: "upstream_error",
        error: "Unexpected Solscan response."
      });
    }

    const rows = Array.isArray(payload.data.items)
      ? payload.data.items
      : [];

    const byOwner = new Map();

    for (const row of rows) {
      const owner = row?.owner;

      if (!validSolanaAddress(owner)) continue;

      const decimals = Number(row.decimals) || 0;
      const raw = String(row.amount_str ?? row.amount ?? "0");

      let rawAmount;

      try {
        rawAmount = BigInt(raw);
      } catch {
        continue;
      }

      if (rawAmount <= 0n) continue;

      const existing = byOwner.get(owner);

      if (existing) {
        existing.rawAmount += rawAmount;
        existing.percentage += Number(row.percentage) || 0;
      } else {
        byOwner.set(owner, {
          owner,
          rawAmount,
          decimals,
          percentage: Number(row.percentage) || 0
        });
      }
    }

    const holders = Array.from(byOwner.values())
      .sort((a, b) =>
        a.rawAmount === b.rawAmount
          ? 0
          : a.rawAmount > b.rawAmount ? -1 : 1
      )
      .slice(0, 100)
      .map((holder, index) => ({
        rank: index + 1,
        owner: holder.owner,
        amount: formatRawAmount(
          holder.rawAmount,
          holder.decimals
        ),
        percentage: Number(
          holder.percentage.toFixed(8)
        ),
        solscanUrl:
          `https://solscan.io/account/${holder.owner}`
      }));

    return json(res, 200, {
      status: "ok",
      mintAddress: mint,
      totalHolders: Number(payload.data.total) || null,
      returnedHolders: holders.length,
      holders,
      updatedAt: new Date().toISOString(),
      source: "Solscan Pro API"
    });

  } catch (error) {
    return json(res, 502, {
      status: "error",
      error: "Unable to retrieve holder data."
    });
  }
}
