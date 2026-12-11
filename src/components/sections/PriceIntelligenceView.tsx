import { Bell, ExternalLink, RefreshCw, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MarketCoin, PriceAlertEntry, PriceIntelResult } from '../../types/aaiyra';

interface PriceIntelligenceViewProps {
  currency: 'USD' | 'INR';
  alerts: PriceAlertEntry[];
  lastIntel?: PriceIntelResult | null;
  onAddAlert: (symbol: string, targetPrice: number, direction: 'above' | 'below') => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
}

function SparklineChart({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) {
    return (
      <div className="h-32 flex items-center justify-center text-xs text-slate-500">
        7-day historical points loading from spot feed...
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 600;
  const h = 140;

  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 12 - ((v - min) / range) * (h - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = positive ? '#22D3EE' : '#FB7185';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36 overflow-visible">
      <polyline fill="none" stroke={stroke} strokeWidth="2.2" points={points} />
    </svg>
  );
}

export function PriceIntelligenceView({
  currency,
  alerts,
  lastIntel,
  onAddAlert,
  onDeleteAlert,
}: PriceIntelligenceViewProps) {
  const [coins, setCoins] = useState<MarketCoin[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState('BTC');
  const [loadingMarket, setLoadingMarket] = useState(true);
  const [marketError, setMarketError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('India');
  const [intelResult, setIntelResult] = useState<PriceIntelResult | null>(lastIntel || null);
  const [searchingIntel, setSearchingIntel] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);

  const [alertTarget, setAlertTarget] = useState('');
  const [alertDir, setAlertDir] = useState<'above' | 'below'>('above');

  useEffect(() => {
    if (lastIntel) setIntelResult(lastIntel);
  }, [lastIntel]);

  const loadMarket = async () => {
    setLoadingMarket(true);
    setMarketError(null);
    try {
      const res = await fetch('/api/market');
      const data = await res.json();
      setCoins(data.coins || []);
      if (data.error) setMarketError(data.error);
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Unable to fetch live markets.');
    } finally {
      setLoadingMarket(false);
    }
  };

  useEffect(() => {
    void loadMarket();
  }, []);

  const searchPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchingIntel(true);
    setIntelError(null);
    try {
      const res = await fetch('/api/price-intel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), region }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setIntelResult(data);
    } catch (err) {
      setIntelError(err instanceof Error ? err.message : 'Price intelligence request failed.');
    } finally {
      setSearchingIntel(false);
    }
  };

  const selected = coins.find((c) => c.symbol === selectedSymbol) ?? coins[0];

  const formatPrice = (coin: MarketCoin) => {
    if (currency === 'INR') {
      return `₹${coin.priceInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
    }
    return `$${coin.priceUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="space-y-6">
      {/* Universal Product Price Intelligence Engine */}
      <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Aaiyra Price Intelligence Engine</h2>
            <p className="text-sm text-slate-400 mt-1">
              Live verified pricing for smartphones, laptops, cars, gold, stocks, or everyday products via Google Search grounding.
            </p>
          </div>
        </div>

        <form onSubmit={searchPrice} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask price of anything (e.g. iPhone 17 Pro 256GB, MacBook Air M4, 24K Gold 10g)"
            className="flex-1 bg-[#07090F] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
          />
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="bg-[#07090F] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200"
          >
            <option value="India">India (INR)</option>
            <option value="United States">United States (USD)</option>
            <option value="United Arab Emirates">UAE (AED)</option>
            <option value="United Kingdom">UK (GBP)</option>
          </select>
          <button
            type="submit"
            disabled={searchingIntel}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-400 text-[#07090F] text-xs font-semibold hover:bg-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {searchingIntel ? 'Searching Sources...' : 'Verify Live Price'}
          </button>
        </form>

        {intelError && <p className="text-sm text-rose-300">{intelError}</p>}

        {intelResult && (
          <div className="p-5 rounded-xl bg-[#07090F] border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="text-cyan-300 font-medium">{intelResult.estimatedOrLiveStatus}</span>
              <span className="tabular-nums">Verified {new Date(intelResult.verifiedAt).toLocaleString()}</span>
            </div>
            <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
              {intelResult.summary}
            </div>
            {intelResult.sources.length > 0 && (
              <div className="pt-3 border-t border-white/8 flex flex-wrap gap-3">
                {intelResult.sources.slice(0, 5).map((src, idx) => (
                  <a
                    key={`${src.uri}-${idx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span className="truncate max-w-[240px]">{src.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Live Crypto Market & Technical Indicators */}
      <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-100">Live Market & Technical Analysis</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Informational market data only · {selected ? `${selected.source}` : 'Live Spot Feed'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadMarket}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs text-slate-200 hover:border-cyan-400/40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingMarket ? 'animate-spin' : ''}`} />
            Refresh Feed
          </button>
        </div>

        {marketError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            {marketError}
          </div>
        )}

        {coins.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {coins.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedSymbol(c.symbol)}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  selected?.symbol === c.symbol
                    ? 'bg-cyan-500/10 border-cyan-400/50'
                    : 'bg-[#07090F] border-white/8 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">{c.symbol}</span>
                  <span className={c.change24h >= 0 ? 'text-emerald-400 tabular-nums' : 'text-rose-400 tabular-nums'}>
                    {c.change24h >= 0 ? '+' : ''}
                    {c.change24h}%
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-slate-100">
                  {formatPrice(c)}
                </div>
              </button>
            ))}
          </div>
        )}

        {selected && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-8 bg-[#07090F] border border-white/8 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-lg font-semibold text-slate-100">
                    {selected.name} ({selected.symbol})
                  </span>
                  <span className="ml-3 text-2xl font-mono font-semibold tabular-nums text-cyan-300">
                    {formatPrice(selected)}
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  {selected.change24h >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-rose-400" />
                  )}
                  <span>Trend: {selected.trend}</span>
                  <span className="text-slate-500">·</span>
                  <span>{selected.isLive ? 'Live' : 'Delayed Snapshot'}</span>
                </div>
              </div>

              <SparklineChart values={selected.sparkline} positive={selected.change24h >= 0} />

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-white/8 text-xs">
                <div>
                  <div className="text-slate-400">RSI (14)</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selected.rsi14 ?? 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">MACD</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selected.macd ? `${selected.macd.macdLine} / ${selected.macd.signalLine}` : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">EMA (20)</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selected.ema20 ? `$${selected.ema20.toLocaleString()}` : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Support</div>
                  <div className="font-mono tabular-nums text-emerald-300 mt-0.5">
                    {selected.support ? `$${selected.support.toLocaleString()}` : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Resistance</div>
                  <div className="font-mono tabular-nums text-rose-300 mt-0.5">
                    {selected.resistance ? `$${selected.resistance.toLocaleString()}` : 'N/A'}
                  </div>
                </div>
              </div>
            </div>

            {/* Price Alerts */}
            <div className="lg:col-span-4 bg-[#07090F] border border-white/8 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Bell className="w-4 h-4 text-cyan-400" />
                Price Alerts ({selected.symbol})
              </div>
              <div className="flex gap-2">
                <select
                  value={alertDir}
                  onChange={(e) => setAlertDir(e.target.value as 'above' | 'below')}
                  className="bg-[#0D121E] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="above">Above</option>
                  <option value="below">Below</option>
                </select>
                <input
                  type="number"
                  value={alertTarget}
                  onChange={(e) => setAlertTarget(e.target.value)}
                  placeholder="USD Price"
                  className="flex-1 bg-[#0D121E] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const num = Number(alertTarget);
                    if (!num) return;
                    void onAddAlert(selected.symbol, num, alertDir);
                    setAlertTarget('');
                  }}
                  className="px-3 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-xs text-cyan-200 cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="space-y-2 max-h-44 overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">No active alerts.</p>
                ) : (
                  alerts.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between text-xs py-2 border-b border-white/6 last:border-b-0"
                    >
                      <span className="font-mono text-slate-200">
                        {a.symbol} {a.direction} ${a.targetPrice.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(a.id)}
                        className="text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
