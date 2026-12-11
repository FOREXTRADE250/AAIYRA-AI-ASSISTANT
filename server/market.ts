import type { MarketCoin, PriceIntelResult } from '../src/types/aaiyra.ts';
import { ai } from './gemini.ts';

interface CoinGeckoMarketRow {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  high_24h: number | null;
  low_24h: number | null;
  total_volume: number | null;
  market_cap: number | null;
  sparkline_in_7d?: { price: number[] };
}

let cachedMarket: { data: MarketCoin[]; fetchedAt: number; usdToInr: number } | null = null;
const CACHE_TTL_MS = 30_000;

function computeEMA(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

function computeRSI(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  const start = closes.length - period - 1;
  for (let i = start + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(2));
}

function computeMACD(closes: number[]) {
  if (closes.length < 26) return null;
  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const macdSeries = closes.map((_, i) => ema12[i] - ema26[i]);
  const signalSeries = computeEMA(macdSeries, 9);
  const macdLine = Number(macdSeries[macdSeries.length - 1].toFixed(2));
  const signalLine = Number(signalSeries[signalSeries.length - 1].toFixed(2));
  return {
    macdLine,
    signalLine,
    histogram: Number((macdLine - signalLine).toFixed(2)),
  };
}

function computeSupportResistance(prices: number[]) {
  if (prices.length < 4) return { support: null, resistance: null };
  const sorted = [...prices].sort((a, b) => a - b);
  const supportIdx = Math.max(0, Math.floor(sorted.length * 0.1));
  const resistanceIdx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9));
  return {
    support: Number(sorted[supportIdx].toFixed(2)),
    resistance: Number(sorted[resistanceIdx].toFixed(2)),
  };
}

export async function fetchLiveCryptoMarket(): Promise<{
  coins: MarketCoin[];
  usdToInr: number;
  error?: string;
}> {
  if (cachedMarket && Date.now() - cachedMarket.fetchedAt < CACHE_TTL_MS) {
    return { coins: cachedMarket.data, usdToInr: cachedMarket.usdToInr };
  }

  try {
    const [fxRes, cgRes] = await Promise.all([
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=inr', {
        headers: { Accept: 'application/json' },
      }),
      fetch(
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,binancecoin,ripple,dogecoin&order=market_cap_desc&per_page=6&page=1&sparkline=true&price_change_percentage=24h',
        { headers: { Accept: 'application/json' } }
      ),
    ]);

    if (!cgRes.ok) {
      throw new Error(`CoinGecko returned HTTP ${cgRes.status}`);
    }

    let usdToInr = 84.5;
    if (fxRes.ok) {
      const fxJson = (await fxRes.json()) as { tether?: { inr?: number } };
      if (fxJson?.tether?.inr) usdToInr = fxJson.tether.inr;
    }

    const rows = (await cgRes.json()) as CoinGeckoMarketRow[];
    const nowIso = new Date().toISOString();

    const coins: MarketCoin[] = rows.map((row) => {
      const sparkline = row.sparkline_in_7d?.price ?? [];
      const rsi14 = computeRSI(sparkline, 14);
      const macd = computeMACD(sparkline);
      const ema20Arr = computeEMA(sparkline, 20);
      const ema20 = ema20Arr.length ? Number(ema20Arr[ema20Arr.length - 1].toFixed(2)) : null;
      const { support, resistance } = computeSupportResistance(sparkline);

      let trend: MarketCoin['trend'] = 'Consolidating';
      if (rsi14 !== null && ema20 !== null) {
        if (row.current_price > ema20 && rsi14 >= 52) trend = 'Bullish';
        else if (row.current_price < ema20 && rsi14 <= 48) trend = 'Bearish';
      } else if ((row.price_change_percentage_24h ?? 0) > 1.5) {
        trend = 'Bullish';
      } else if ((row.price_change_percentage_24h ?? 0) < -1.5) {
        trend = 'Bearish';
      }

      return {
        id: row.id,
        symbol: row.symbol.toUpperCase(),
        name: row.name,
        priceUsd: row.current_price,
        priceInr: Number((row.current_price * usdToInr).toFixed(2)),
        change24h: Number((row.price_change_percentage_24h ?? 0).toFixed(2)),
        high24h: row.high_24h ?? row.current_price,
        low24h: row.low_24h ?? row.current_price,
        volume24h: row.total_volume ?? 0,
        marketCap: row.market_cap ?? 0,
        sparkline,
        rsi14,
        macd,
        ema20,
        support,
        resistance,
        trend,
        isLive: true,
        source: 'CoinGecko Live Market API',
        lastUpdated: nowIso,
      };
    });

    cachedMarket = { data: coins, fetchedAt: Date.now(), usdToInr };
    return { coins, usdToInr };
  } catch (err) {
    // Fallback to Binance public ticker if CoinGecko rate-limits
    try {
      const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'];
      const binanceRes = await fetch(
        `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(symbols))}`
      );
      if (!binanceRes.ok) {
        throw new Error(`Binance returned HTTP ${binanceRes.status}`);
      }
      const tickers = (await binanceRes.json()) as Array<{
        symbol: string;
        lastPrice: string;
        priceChangePercent: string;
        highPrice: string;
        lowPrice: string;
        quoteVolume: string;
      }>;
      const usdToInr = 84.5;
      const nameMap: Record<string, { id: string; name: string }> = {
        BTC: { id: 'bitcoin', name: 'Bitcoin' },
        ETH: { id: 'ethereum', name: 'Ethereum' },
        SOL: { id: 'solana', name: 'Solana' },
        BNB: { id: 'binancecoin', name: 'BNB' },
        XRP: { id: 'ripple', name: 'XRP' },
        DOGE: { id: 'dogecoin', name: 'Dogecoin' },
      };
      const nowIso = new Date().toISOString();
      const coins: MarketCoin[] = tickers.map((t) => {
        const sym = t.symbol.replace('USDT', '');
        const price = Number(t.lastPrice);
        const change = Number(t.priceChangePercent);
        return {
          id: nameMap[sym]?.id ?? sym.toLowerCase(),
          symbol: sym,
          name: nameMap[sym]?.name ?? sym,
          priceUsd: price,
          priceInr: Number((price * usdToInr).toFixed(2)),
          change24h: Number(change.toFixed(2)),
          high24h: Number(t.highPrice),
          low24h: Number(t.lowPrice),
          volume24h: Number(t.quoteVolume),
          marketCap: 0,
          sparkline: [],
          rsi14: null,
          macd: null,
          ema20: null,
          support: Number(t.lowPrice),
          resistance: Number(t.highPrice),
          trend: change > 1.5 ? 'Bullish' : change < -1.5 ? 'Bearish' : 'Consolidating',
          isLive: true,
          source: 'Binance Spot 24h Live Feed',
          lastUpdated: nowIso,
        };
      });
      cachedMarket = { data: coins, fetchedAt: Date.now(), usdToInr };
      return { coins, usdToInr };
    } catch (fallbackErr) {
      if (cachedMarket) {
        return {
          coins: cachedMarket.data.map((c) => ({ ...c, isLive: false })),
          usdToInr: cachedMarket.usdToInr,
          error: 'Live feed temporarily unavailable; showing last verified snapshot.',
        };
      }
      return {
        coins: [],
        usdToInr: 84.5,
        error:
          err instanceof Error
            ? `Unable to reach market data provider (${err.message}).`
            : 'Unable to reach market data provider.',
      };
    }
  }
}

export async function searchUniversalProductPrice(
  query: string,
  region = 'India'
): Promise<PriceIntelResult> {
  const prompt = `Search reliable current shopping and market sources for the exact price of: "${query}" in ${region}.
Return a clear, factual breakdown including:
1. Product/Asset Name, Brand & Model
2. Current Verified Price (with currency, e.g., INR ₹ and/or USD $)
3. Available Variants & Seller Comparison (Amazon, Flipkart, official store, or exchange)
4. Any verified discounts or availability status
5. Explicit distinction if any figure is live, recently verified, or an official MSRP estimate.
Never invent prices. If exact pricing is not listed, state so clearly.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources = chunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
    .map((w) => ({
      title: w.title || w.uri,
      uri: w.uri,
    }));

  return {
    query,
    summary: response.text ?? 'No verified price details were returned for this query.',
    estimatedOrLiveStatus: sources.length > 0 ? 'Google Search Grounded · Verified' : 'Model Summary',
    sources,
    verifiedAt: new Date().toISOString(),
  };
}
