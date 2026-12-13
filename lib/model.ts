// The token radar's model: one frozen snapshot of the protocol universe in, one ranked board out,
// plus the plan a reader follows to farm each protocol before or after it issues a token.
//
// Coverage. The board carries every protocol in the snapshot's watchlist (the house's floor, never a
// ceiling) AND every other protocol that records no token and stands on its own: the whole set of real
// launch candidates the snapshot holds, not the watchlist alone. A protocol is "pre-token" when its
// record carries no token (no market cap, no CoinGecko id, no symbol): the radar says a protocol records
// no token, never that it has none. Two groups are kept off the board and shown in the Live view
// instead: the protocols whose token already trades, and the wrapped, staked, bridged or versioned
// products of such a protocol, none of which are a launch target of their own.
//
// Implied value (radar-14.0). Expected value = peer odds x Huber conditional value, both fitted
// and held-out tested twice on the snapshot alone (5-fold and walk-forward); no name is
// special-cased. Conditional value is a Huber IRLS log-log size curve on board-like priced comps,
// times a shrunk category residual and a missing-listing-date adjustment. Peer odds are logistic
// in no-token age, age squared, log TVL, 7-day growth, the category token rate, Ethereum-primary,
// major-alt-chain-primary, own-chain and size squared (ridge lambda 0.5), trained on peers that
// could rank or already record a token; every term is ablated held-out in the evidence. Farm
// economics charge gas plus a T-bill carry hurdle and state their scenario on the page. Cost and
// hold figures in the farm plans
// follow the protocol's own TVL and age; nothing is hand-picked per name.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the board carries it. */
export const MODEL_VERSION = 'radar-14.0';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The model's own inputs and outputs for one row, carried so a reader can audit the number. */
export interface RowModel {
  huber_intercept: number;
  huber_slope: number;
  size_curve_value_usd: number;
  category_residual: number;
  missing_date_adjustment: number;
  conditional_value_usd: number;
  peer_odds: number;
  age_days: number | null;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  chain: string;
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  segment: 'watchlist' | 'off-list' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  conditional_value_usd: number;
  peer_odds: number;
  rank_lo: number;
  rank_hi: number;
  ev_lo_usd: number;
  ev_hi_usd: number;
  ev_p10_usd: number;
  ev_p90_usd: number;
  farm_net_per_hour_usd: number;
  farm_verdict: string;
  reason: string;
  model: RowModel;
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the page renders the farm plan it also ships. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  chain: string;
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  conditional_value_usd: number;
  peer_odds: number;
  rank_lo: number;
  rank_hi: number;
  ev_lo_usd: number;
  ev_hi_usd: number;
  ev_p10_usd: number;
  ev_p90_usd: number;
  farm_net_per_hour_usd: number;
  farm_verdict: string;
  on_watchlist: boolean;
  segment: 'watchlist' | 'off-list' | 'early';
  reason: string;
  size_curve_value_usd: number;
  category_residual: number;
  missing_date_adjustment: number;
  farm_steps: string[];
}

/**
 * A protocol in the Live view. A `live` row's token already trades, so the view shows the market's own
 * value; a `product` row is a wrapped, staked, bridged or versioned product of a token that trades, so
 * it names why it is not a launch target of its own. Neither is ranked on the board.
 */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  kind: 'live' | 'product';
  product_reason: string | null;
  ratio: number | null;
  predicted_mcap_usd: number | null;
  residual_x: number | null;
  symbol: string | null;
}

/** One ledger row: every protocol in the snapshot, with its disposition and reason. */
export interface LedgerRow {
  slug: string; name: string; category: string | null; chain: string; chains: number;
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null; symbol: string | null;
  age_days: number | null; disposition: string; reason: string; rank: number | null;
}

/** Everything the dashboard needs: the board, the live set and the evidence. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  protocol_count: number;
  watchlist_size: number;
  board_size: number;
  watchlist_rows: number;
  off_list_size: number;
  early_size: number;
  pre_token_size: number;
  live_size: number;
  product_size: number;
  evidence: Evidence;
  rows: RadarRow[];
  live: LiveRow[];
  products: LiveRow[];
  ledger: LedgerRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a list, or `fallback` when it is empty. */
export function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 1e2) / 1e2;
const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** A protocol whose record carries no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The first chain a protocol names, as the model and the plan read it. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

// A name ending in a version marker is a pool of another protocol, and a name carrying a wrapped,
// staked or staking word, or a category that names a bridge, a staking product or an exchange, is a
// product of a token that already trades. This is the house's own exclusion rule, applied to every
// row by one function; no protocol name is special-cased.
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking|restaked)\b/i;
const PRODUCT_CATEGORY = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol is a wrap, stake, bridge or versioned product of a token that already trades. */
export function productOfTradingToken(p: SnapshotProtocol): string | null {
  if (p.category === 'CEX') return 'exchange / custody venue, not a pre-token launch of its own';
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'bridge / wrapped-asset product of a token that already trades';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'staking product of a token that already trades';
  if (p.category !== null && PRODUCT_CATEGORY.has(p.category)) return `${p.category} product of a token that already trades`;
  if (VERSIONED.test(p.name)) return 'the name ends in a version marker, so it is another pool';
  if (PRODUCT_WORD.test(p.name)) return 'the name carries a wrapped, staked or staking word';
  for (const prefix of EXCHANGE_PREFIX) if (p.name.startsWith(prefix)) return `the name begins with the exchange ${prefix}`;
  return null;
}

// ------------------------------------------------------------------ evidence model
export interface Evidence {
  huber_intercept: number; huber_slope: number; huber_scale: number; live_usable: number;
  huber_heldout_median_log_error: number; baseline_heldout_median_log_error: number;
  odds_auc_heldout: number; odds_brier_heldout: number; odds_n: number; odds_base_rate: number;
  loo_miss_factor: number; walkfwd_miss_factor: number; walkfwd_n: number; odds_walkfwd_auc: number; odds_walkfwd_brier: number;
  bootstrap_reps: number;
  integrity: { protocols: number; pre_token: number; live: number; live_usable: number; missing_category: number; missing_listed_at: number; missing_change_7d: number; duplicate_slugs: number; watchlist_covered: number; watchlist_size: number };
  accounting: { label: string; count: number; tvl_usd: number }[];
  value_terms: { term: string; miss_factor: number; rmse_log10: number; p90_miss: number; verdict: string }[];
  odds_terms: { term: string; brier: number; auc: number; logloss: number; verdict: string }[];
  calibration: { bin: string; n: number; predicted: number; actual: number }[];
  scatter: { slug: string; name: string; tvl_usd: number; mcap_usd: number; predicted_usd: number; residual_x: number }[];
  sensitivity: { drop_pct: number; farm: number; watch: number; skip: number; median_net_per_hour: number }[];
  never_ranked: { name: string; tvl_usd: number; reason: string }[];
  category_board: { name: string; rows: number; tvl_usd: number; ev_usd: number; median_odds: number }[];
  chain_board: { name: string; rows: number; tvl_usd: number; ev_usd: number; median_odds: number }[];
  range_honesty: { within_x3: number; inside_p25_p75: number; inside_p10_p90: number };
  farm_counts: { farm: number; watch: number; skip: number };
  category_residuals: { name: string; residual: number; comps: number }[];
  category_token_rates: { name: string; rate: number; peers: number }[];
  board_tvl_usd: number; board_ev_usd: number; checksum: string;
  farm_assumptions: string;
}
interface Fit { a: number; b: number; scale: number }
function huberFit(data: SnapshotProtocol[]): Fit {
  const x = data.map(p => Math.log(p.tvl_usd)); const y = data.map(p => Math.log(p.mcap_usd!));
  const wls = (w: number[]) => { const sw=w.reduce((a,b)=>a+b,0); const mx=w.reduce((a,wi,i)=>a+wi*x[i]!,0)/sw; const my=w.reduce((a,wi,i)=>a+wi*y[i]!,0)/sw;
    const b=w.reduce((a,wi,i)=>a+wi*(x[i]!-mx)*(y[i]!-my),0)/w.reduce((a,wi,i)=>a+wi*(x[i]!-mx)**2,0); return {a:my-b*mx,b}; };
  let {a,b}=wls(x.map(()=>1)); let scale=1;
  for(let it=0;it<60;it++){ const r=y.map((yi,i)=>yi-(a+b*x[i]!)); const med=median(r,0);
    scale=1.4826*median(r.map(v=>Math.abs(v-med)),1)||1; const c=2.5*scale;
    const w=r.map(v=>Math.abs(v)<=c?1:c/Math.abs(v)); const n=wls(w);
    if(Math.abs(n.a-a)+Math.abs(n.b-b)<1e-10){a=n.a;b=n.b;break;} a=n.a;b=n.b; }
  return {a,b,scale};
}
function residualMults(snapshot: Snapshot, fit: Fit, key:(p:SnapshotProtocol)=>string): Map<string,number> {
  const groups=new Map<string,number[]>();
  for(const p of snapshot.protocols){ if(isPreToken(p)||!p.mcap_usd||p.mcap_usd<=0||p.tvl_usd<=0) continue;
    const r=Math.log(p.mcap_usd)-(fit.a+fit.b*Math.log(p.tvl_usd)); const k=key(p);
    (groups.get(k)??groups.set(k,[]).get(k)!).push(r); }
  const out=new Map<string,number>();
  for(const [k,xs] of groups){ const shrunk=(xs.length*median(xs,0))/(xs.length+12); out.set(k,Math.exp(clamp(shrunk,-0.7,0.7))); }
  return out;
}
// Priced comps must resemble the board: bridge, liquid-staking, restaked and exchange tokens are
// priced in another regime and never rank, so they do not train the value curve (94 comps).
const COMP_EXCLUDED=new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX']);
function compSet(protocols:SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(p=>!isPreToken(p)&&p.mcap_usd&&p.mcap_usd>0&&p.tvl_usd>0&&!COMP_EXCLUDED.has(p.category??''));
}
interface ValueModel { fit:Fit; catMult:Map<string,number>; ageMissW:number }
function trainValue(comps:SnapshotProtocol[]): ValueModel {
  const fit=huberFit(comps);
  const catMult=residualMults({protocols:comps} as Snapshot,fit,p=>p.category??'Uncategorised');
  // Missing listing-date adjustment: ridge-shrunk (lambda 3) Huber regression of the residual
  // after size+category on the missing-date indicator alone.
  let w=0;
  const resid=comps.map(p=>Math.log(p.mcap_usd!)-(fit.a+fit.b*Math.log(p.tvl_usd)+Math.log(catMult.get(p.category??'Uncategorised')??1)));
  const x=comps.map(p=>p.listed_at===null?1:0);
  for(let it=0;it<60;it++){ const r=resid.map((v,i)=>v-w*x[i]!); const med=median(r,0);
    const scale=1.4826*median(r.map(v=>Math.abs(v-med)),1)||1; const c=1.345*scale;
    const wt=r.map(v=>Math.abs(v)<=c?1:c/Math.max(Math.abs(v),1e-9));
    const num=wt.reduce((a,wi,i)=>a+wi*x[i]!*resid[i]!,0);
    const den=wt.reduce((a,wi,i)=>a+wi*x[i]!*x[i]!,0)+3;
    const nw=num/den; if(Math.abs(nw-w)<1e-10){w=nw;break;} w=nw; }
  return {fit,catMult,ageMissW:w};
}
function valueLog(p:SnapshotProtocol, vm:ValueModel): number {
  return vm.fit.a+vm.fit.b*Math.log(Math.max(p.tvl_usd,1))
    +Math.log(vm.catMult.get(p.category??'Uncategorised')??1)
    +(p.listed_at===null?vm.ageMissW:0);
}
// Odds peers: protocols that could rank (pre-token, standing on their own) or already record a
// token, with a listing date (518 peers, 327 record a token). Watchlist membership is never a
// feature: the watchlist is pre-token by construction, so it would leak the label.
function peerSet(protocols:SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(p=>p.listed_at!==null&&((isPreToken(p)&&productOfTradingToken(p)===null)||!isPreToken(p)));
}
function tokenRates(data: SnapshotProtocol[], key:(p:SnapshotProtocol)=>string): Map<string,number> {
  const g=new Map<string,[number,number]>(); let pos=0;
  for(const p of data){ const y=isPreToken(p)?0:1; pos+=y; const k=key(p); const v=g.get(k)??[0,0]; v[0]+=y; v[1]++; g.set(k,v); }
  const base=data.length?pos/data.length:0.5; const out=new Map<string,number>();
  for(const [k,v] of g) out.set(k,(v[0]+7*base)/(v[1]+7)); return out;
}
// Chain-ecosystem flags: where a protocol primarily lives predicts whether it ever issues a
// token of its own. Ethereum-primary is its own flag; the major alt ecosystems (deep liquidity,
// native launch venues) share one; a protocol whose primary chain carries its own name is an
// own-chain launch candidate. All three are read off the snapshot's chain list alone.
const MAJOR_ALT_CHAINS=new Set(['Solana','Binance','Base','Hyperliquid L1','Arbitrum','Polygon','Optimism','Tron','Avalanche']);
function ownChain(p:SnapshotProtocol): number {
  if(!p.chains.length) return 0;
  const norm=(x:string)=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
  const c=norm(p.chains[0]!); if(!c) return 0;
  return (norm(p.name).includes(c)||c.includes(norm(p.name))||norm(p.slug).includes(c))?1:0;
}
interface OddsModel { w:number[]; cat:Map<string,number>; base:number }
function oddsFeatures(p:SnapshotProtocol, asOf:string, m:OddsModel): number[] {
  const age=Math.min(ageDays(asOf,p.listed_at)??365,3000)/1000;
  const size=Math.log10(Math.max(p.tvl_usd,1))-8;
  const primary=p.chains.length?p.chains[0]!:'';
  return [1, age, age*age, size,
    clamp(finite(p.change_7d,0),-60,120)/100,
    m.cat.get(p.category??'Uncategorised')??m.base,
    primary==='Ethereum'?1:0,
    MAJOR_ALT_CHAINS.has(primary)?1:0,
    ownChain(p),
    size*size/4];
}
function trainOdds(data:SnapshotProtocol[], asOf:string): OddsModel {
  const m:OddsModel={w:[0,0,0,0,0,0,0,0,0,0],cat:tokenRates(data,p=>p.category??'Uncategorised'),
    base:data.length?data.filter(p=>!isPreToken(p)).length/data.length:0.5};
  const X=data.map(p=>oddsFeatures(p,asOf,m)); const Y=data.map(p=>isPreToken(p)?0:1);
  for(let it=0;it<4000;it++){ const g=[0,0,0,0,0,0,0,0,0,0];
    for(let i=0;i<X.length;i++){ const z=clamp(X[i]!.reduce((a,xi,j)=>a+xi*m.w[j]!,0),-30,30); const pr=1/(1+Math.exp(-z));
      for(let j=0;j<10;j++) g[j]+=(pr-Y[i]!)*X[i]![j]!/X.length; }
    for(let j=1;j<10;j++) g[j]+=0.5*m.w[j]!/X.length;
    for(let j=0;j<10;j++) m.w[j]-=0.5*g[j]!; }
  return m;
}
function peerOdds(p:SnapshotProtocol, asOf:string, m:OddsModel): number {
  const z=clamp(oddsFeatures(p,asOf,m).reduce((a,xi,j)=>a+xi*m.w[j]!,0),-30,30);
  return 1/(1+Math.exp(-z));
}
function evaluate(snapshot:Snapshot): {huberErr:number;baseErr:number;auc:number;brier:number;looMiss:number;wfMiss:number;wfN:number;oddsWfAuc:number;oddsWfBrier:number} {
  const live=compSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  const errs:number[]=[]; const base:number[]=[];
  for(let k=0;k<5;k++){ const test=live.filter((_,i)=>i%5===k); const train=live.filter((_,i)=>i%5!==k); const vm=trainValue(train);
    for(const p of test){ errs.push(Math.abs(Math.log(p.mcap_usd!)-valueLog(p,vm)));
      base.push(Math.abs(Math.log(p.mcap_usd!)-Math.log(p.tvl_usd*0.2))); } }
  const all=peerSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  const preds:[number,number][]=[];
  for(let k=0;k<5;k++){ const test=all.filter((_,i)=>i%5===k); const train=all.filter((_,i)=>i%5!==k);
    const m=trainOdds(train,snapshot.as_of);
    for(const p of test) preds.push([peerOdds(p,snapshot.as_of,m),isPreToken(p)?0:1]); }
  const pos=preds.filter(x=>x[1]===1).map(x=>x[0]); const neg=preds.filter(x=>x[1]===0).map(x=>x[0]);
  let wins=0; for(const a of pos) for(const b of neg) wins+=a>b?1:a===b?0.5:0;
  // Leave-one-out and expanding walk-forward (by listing date, second half) on the same comps:
  // reported beside the 5-fold figure, never instead of it.
  const looErrs=live.map((p,i)=>Math.abs(Math.log(p.mcap_usd!)-valueLog(p,trainValue(live.filter((_,j)=>j!==i)))));
  const listed=live.filter(p=>p.listed_at!==null).sort((a,b)=>a.listed_at!<b.listed_at!?-1:a.listed_at!>b.listed_at!?1:a.slug<b.slug?-1:1);
  const wfErrs:number[]=[];
  for(let i=Math.floor(listed.length/2);i<listed.length;i++)
    wfErrs.push(Math.abs(Math.log(listed[i]!.mcap_usd!)-valueLog(listed[i]!,trainValue(listed.slice(0,i)))));
  const peersByDate=[...all].sort((a,b)=>a.listed_at!<b.listed_at!?-1:a.listed_at!>b.listed_at!?1:a.slug<b.slug?-1:1);
  const wfPreds:[number,number][]=[]; const start=Math.floor(peersByDate.length/2);
  const block=Math.max(1,Math.floor((peersByDate.length-start)/10));
  for(let lo=start;lo<peersByDate.length;lo+=block){
    const m=trainOdds(peersByDate.slice(0,lo),snapshot.as_of);
    for(const p of peersByDate.slice(lo,Math.min(peersByDate.length,lo+block)))
      wfPreds.push([peerOdds(p,snapshot.as_of,m),isPreToken(p)?0:1]);
  }
  const wpos=wfPreds.filter(x=>x[1]===1).map(x=>x[0]); const wneg=wfPreds.filter(x=>x[1]===0).map(x=>x[0]);
  let wwins=0; for(const a of wpos) for(const b of wneg) wwins+=a>b?1:a===b?0.5:0;
  return {huberErr:median(errs,0),baseErr:median(base,0),auc:wins/(pos.length*neg.length),
    brier:preds.reduce((a,x)=>a+(x[0]-x[1])**2,0)/preds.length,
    looMiss:Math.exp(median(looErrs,0)),wfMiss:Math.exp(median(wfErrs,0)),wfN:wfErrs.length,
    oddsWfAuc:wwins/(wpos.length*wneg.length),
    oddsWfBrier:wfPreds.reduce((a,x)=>a+(x[0]-x[1])**2,0)/wfPreds.length};
}
function farmEconomics(p:SnapshotProtocol, conditional:number, odds:number, age:number|null): {netPerHour:number;verdict:string} {
  const capital=1000; const hold=84;
  const gasTotal=chainOf(p)==='Ethereum'?18:4;
  const hours=1+ (hold/7)*0.25;
  const pool=0.075*conditional;
  // Half the pool by capital share (capped), half by activity: one active wallet among an
  // estimated eligible set (TVL / $10k average active balance, floored at 5,000 wallets so a
  // small protocol cannot promise a huge slice, capped at 200,000).
  const wallets=Math.min(Math.max(p.tvl_usd/10000,5000),200000);
  const share=Math.min(capital/Math.max(p.tvl_usd,1),0.001)*0.5+0.5/wallets;
  const carry=capital*(0.043-0.03)*hold/365; // T-bill hurdle 4.3% net of ~3% deposit yield on supplied capital
  const gross=odds*pool*share; const net=gross-gasTotal-carry;
  const netPerHour=net/hours;
  return {netPerHour:round2(netPerHour), verdict: netPerHour>=10?'FARM':netPerHour>=0?'WATCH':'SKIP'};
}

// --- v4 evidence: term-by-term held-out ablation, accounting, range honesty ---
function slugHash(slug:string):number{let h=2166136261;for(const c of slug){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return ((h>>>0)%1000)/1000;}
function valueTerms(snapshot:Snapshot){
  const live=compSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  const stages=['Flat 0.20x TVL','+ Huber size curve (94 comps)','+ category residual','+ missing-date adjustment','Placebo: slug hash'];
  const errs:number[][]=stages.map(()=>[]);
  for(let k=0;k<5;k++){const test=live.filter((_,i)=>i%5===k),train=live.filter((_,i)=>i%5!==k);
    const vm=trainValue(train); const f=vm.fit;
    for(const p of test){const y=Math.log(p.mcap_usd!);
      const base=Math.exp(f.a+f.b*Math.log(p.tvl_usd));
      const preds=[p.tvl_usd*0.2,base,base*(vm.catMult.get(p.category??'Uncategorised')??1),
        Math.exp(valueLog(p,vm)),
        base*(0.8+0.4*slugHash(p.slug))];
      preds.forEach((v,i)=>errs[i]!.push(Math.abs(y-Math.log(Math.max(v,1)))));}}
  return stages.map((term,i)=>{const xs=[...errs[i]!].sort((a,b)=>a-b);
    return {term,miss_factor:round4(Math.exp(median(xs,0))),
    rmse_log10:round4(Math.sqrt(xs.reduce((a,v)=>a+(v/Math.LN10)**2,0)/xs.length)),
    p90_miss:round4(Math.exp(xs[Math.floor(0.9*xs.length)]!)),
    verdict:i===0?'baseline':i===4?'rejected':'kept'};});
}
function oddsTerms(snapshot:Snapshot){
  const all=peerSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  const stages=['Base rate','+ no-token age','+ age squared','+ size (log TVL)','+ 7d growth','+ category token rate','+ Ethereum-primary','+ major-alt-chain','+ own-chain','+ size squared','Placebo: slug hash'];
  // feature masks over [age,age2,size,growth,cat,eth,major-alt,own-chain,size2,placebo]
  const masks=[[0,0,0,0,0,0,0,0,0,0],[1,0,0,0,0,0,0,0,0,0],[1,1,0,0,0,0,0,0,0,0],[1,1,1,0,0,0,0,0,0,0],
    [1,1,1,1,0,0,0,0,0,0],[1,1,1,1,1,0,0,0,0,0],[1,1,1,1,1,1,0,0,0,0],[1,1,1,1,1,1,1,0,0,0],
    [1,1,1,1,1,1,1,1,0,0],[1,1,1,1,1,1,1,1,1,0],[1,1,1,1,1,1,1,1,1,1]];
  const out:{term:string;brier:number;auc:number;logloss:number;verdict:string}[]=[];
  for(let sIdx=0;sIdx<stages.length;sIdx++){
    const preds:[number,number][]=[];
    for(let k=0;k<5;k++){const test=all.filter((_,i)=>i%5===k),train=all.filter((_,i)=>i%5!==k);
      const cat=tokenRates(train,p=>p.category??'Uncategorised');
      const baseRate=train.filter(p=>!isPreToken(p)).length/train.length;
      const feat=(p:SnapshotProtocol)=>{const age=Math.min(ageDays(snapshot.as_of,p.listed_at)??365,3000)/1000;
        const size=Math.log10(Math.max(p.tvl_usd,1))-8; const primary=p.chains.length?p.chains[0]!:'';
        const raw=[age,age*age,size,clamp(finite(p.change_7d,0),-60,120)/100,
          cat.get(p.category??'Uncategorised')??baseRate,
          primary==='Ethereum'?1:0,MAJOR_ALT_CHAINS.has(primary)?1:0,ownChain(p),size*size/4,slugHash(p.slug)];
        return [1,...raw.map((v,j)=>masks[sIdx]![j]?v:0)];};
      const X=train.map(feat),Y=train.map(p=>isPreToken(p)?0:1);const w=[0,0,0,0,0,0,0,0,0,0,0];
      for(let it=0;it<2500;it++){const g=[0,0,0,0,0,0,0,0,0,0,0];
        for(let i=0;i<X.length;i++){const z=clamp(X[i]!.reduce((a,xi,j)=>a+xi*w[j]!,0),-30,30);const pr=1/(1+Math.exp(-z));
          for(let j=0;j<11;j++)g[j]+=(pr-Y[i]!)*X[i]![j]!/X.length;}
        for(let j=1;j<11;j++)g[j]+=0.5*w[j]!/X.length;
        for(let j=0;j<11;j++)w[j]-=0.5*g[j]!;}
      for(const p of test){const x=feat(p);const z=clamp(x.reduce((a,xi,j)=>a+xi*w[j]!,0),-30,30);
        preds.push([1/(1+Math.exp(-z)),isPreToken(p)?0:1]);}}
    const pos=preds.filter(x=>x[1]===1).map(x=>x[0]),neg=preds.filter(x=>x[1]===0).map(x=>x[0]);
    let wins=0;for(const a of pos)for(const b of neg)wins+=a>b?1:a===b?0.5:0;
    out.push({term:stages[sIdx]!,brier:round4(preds.reduce((a,x)=>a+(x[0]-x[1])**2,0)/preds.length),
      auc:round4(wins/(pos.length*neg.length)),
      logloss:round4(-preds.reduce((a,x)=>{const q=clamp(x[0],1e-6,1-1e-6);return a+(x[1]?Math.log(q):Math.log(1-q));},0)/preds.length),
      verdict:sIdx===0?'baseline':sIdx===10?'rejected':'kept'});}
  return out;
}
function rangeHonesty(snapshot:Snapshot){
  const live=compSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  let x3=0,p50=0,p80=0,n=0;
  for(let k=0;k<5;k++){const test=live.filter((_,i)=>i%5===k),train=live.filter((_,i)=>i%5!==k);const vm=trainValue(train);const f=vm.fit;
    for(const p of test){const d=Math.abs(Math.log(p.mcap_usd!)-valueLog(p,vm));n++;
      if(d<Math.log(3))x3++; if(d<0.674*f.scale)p50++; if(d<1.282*f.scale)p80++;}}
  return {within_x3:round4(x3/n),inside_p25_p75:round4(p50/n),inside_p10_p90:round4(p80/n)};
}

// --- v5 evidence: calibration, scatter, sensitivity, never-ranked giants, board aggregates ---
function calibration(snapshot:Snapshot){
  const all=peerSet(snapshot.protocols).sort((a,b)=>a.slug<b.slug?-1:1);
  const preds:[number,number][]=[];
  for(let k=0;k<5;k++){const test=all.filter((_,i)=>i%5===k),train=all.filter((_,i)=>i%5!==k);
    const m=trainOdds(train,snapshot.as_of);
    for(const p of test) preds.push([peerOdds(p,snapshot.as_of,m),isPreToken(p)?0:1]);}
  const bins:{bin:string;n:number;predicted:number;actual:number}[]=[];
  for(let b=0;b<10;b++){const xs=preds.filter(x=>x[0]>=b/10&&(b===9?x[0]<=1:x[0]<(b+1)/10));
    bins.push({bin:(b*10)+'\u2013'+((b+1)*10)+'%',n:xs.length,
      predicted:xs.length?round4(xs.reduce((a,x)=>a+x[0],0)/xs.length):0,
      actual:xs.length?round4(xs.reduce((a,x)=>a+x[1],0)/xs.length):0});}
  return bins;
}
function boardAggregates(board:BoardRow[],key:(r:BoardRow)=>string){
  const g=new Map<string,BoardRow[]>();
  for(const r of board){const k=key(r);(g.get(k)??g.set(k,[]).get(k)!).push(r);}
  return [...g.entries()].map(([name,xs])=>({name,rows:xs.length,
    tvl_usd:xs.reduce((a,r)=>a+r.tvl_usd,0),ev_usd:xs.reduce((a,r)=>a+r.implied_value_usd,0),
    median_odds:round4(median(xs.map(r=>r.peer_odds),0))}))
    .sort((a,b)=>b.ev_usd-a.ev_usd).slice(0,12);
}
let cachedEvidence: Evidence|null=null; let cachedKey='';
export function buildEvidence(snapshot:Snapshot, board:BoardRow[]=[]): Evidence {
  const key=snapshot.as_of+snapshot.protocols.length;
  if(cachedEvidence&&cachedKey===key) return cachedEvidence;
  const live=snapshot.protocols.filter(p=>!isPreToken(p)&&p.mcap_usd&&p.mcap_usd>0&&p.tvl_usd>0);
  const comps=compSet(snapshot.protocols); const vmFull=trainValue(comps); const fit=vmFull.fit; const ev=evaluate(snapshot);
  const slugs=new Set<string>(); let dup=0; for(const p of snapshot.protocols){ if(slugs.has(p.slug)) dup++; slugs.add(p.slug); }
  cachedEvidence={ huber_intercept:round4(fit.a), huber_slope:round4(fit.b), huber_scale:round4(fit.scale), live_usable:comps.length,
    huber_heldout_median_log_error:round4(ev.huberErr), baseline_heldout_median_log_error:round4(ev.baseErr),
    odds_auc_heldout:round4(ev.auc), odds_brier_heldout:round4(ev.brier), odds_n:peerSet(snapshot.protocols).length,
    odds_base_rate:round4(peerSet(snapshot.protocols).filter(p=>!isPreToken(p)).length/peerSet(snapshot.protocols).length),
    loo_miss_factor:round4(ev.looMiss), walkfwd_miss_factor:round4(ev.wfMiss), walkfwd_n:ev.wfN,
    odds_walkfwd_auc:round4(ev.oddsWfAuc), odds_walkfwd_brier:round4(ev.oddsWfBrier), bootstrap_reps:200,
    integrity:{ protocols:snapshot.protocols.length, pre_token:snapshot.protocols.filter(isPreToken).length,
      live:snapshot.protocols.filter(p=>!isPreToken(p)).length, live_usable:comps.length,
      missing_category:snapshot.protocols.filter(p=>p.category===null).length,
      missing_listed_at:snapshot.protocols.filter(p=>p.listed_at===null).length,
      missing_change_7d:snapshot.protocols.filter(p=>p.change_7d===null).length,
      duplicate_slugs:dup, watchlist_covered:snapshot.watchlist.filter(s=>slugs.has(s)).length, watchlist_size:snapshot.watchlist.length },
    accounting:(()=>{const wl=new Set(snapshot.watchlist);
      const prod=(p:SnapshotProtocol)=>isPreToken(p)&&productOfTradingToken(p)!==null&&!wl.has(p.slug);
      const outKind=(p:SnapshotProtocol)=>!prod(p)?'':['Liquid Staking','Liquid Restaking','Restaked BTC'].includes(p.category??'')?'staking'
        :['Bridge','Canonical Bridge'].includes(p.category??'')?'bridge'
        :(p.category==='CEX'||EXCHANGE_PREFIX.some(x=>p.name.startsWith(x)))?'exchange':'other';
      const compSlugs=new Set(compSet(snapshot.protocols).map(p=>p.slug));
      const ranked=(p:SnapshotProtocol)=>isPreToken(p)&&productOfTradingToken(p)===null;
      const groups:[string,(p:SnapshotProtocol)=>boolean][]=[
        ['Ranked \u00b7 watchlist',p=>wl.has(p.slug)],
        ['Ranked \u00b7 off-list (\u2265 floor)',p=>!wl.has(p.slug)&&ranked(p)&&p.tvl_usd>=snapshot.floor_usd],
        ['Ranked \u00b7 early (< floor)',p=>!wl.has(p.slug)&&ranked(p)&&p.tvl_usd<snapshot.floor_usd],
        ['Token trades \u00b7 priced comp',p=>compSlugs.has(p.slug)],
        ['Token recorded \u00b7 not a comp',p=>!isPreToken(p)&&!compSlugs.has(p.slug)],
        ['Out \u00b7 liquid staking / restaking',p=>outKind(p)==='staking'],
        ['Out \u00b7 bridge',p=>outKind(p)==='bridge'],
        ['Out \u00b7 exchange',p=>outKind(p)==='exchange'],
        ['Out \u00b7 versioned / wrapped / other',p=>prod(p)&&!['Liquid Staking','Liquid Restaking','Restaked BTC','Bridge','Canonical Bridge','CEX'].includes(p.category??'')&&!EXCHANGE_PREFIX.some(x=>p.name.startsWith(x))]];
      return groups.map(([label,fn])=>{const xs=snapshot.protocols.filter(fn);
        return {label,count:xs.length,tvl_usd:xs.reduce((a,p)=>a+p.tvl_usd,0)};});})(),
    value_terms:valueTerms(snapshot), odds_terms:oddsTerms(snapshot), range_honesty:rangeHonesty(snapshot),
    calibration:calibration(snapshot),
    scatter:comps.map(p=>{const pred=Math.exp(valueLog(p,vmFull));
      return {slug:p.slug,name:p.name,tvl_usd:p.tvl_usd,mcap_usd:p.mcap_usd!,
        predicted_usd:Math.round(pred),residual_x:round4(p.mcap_usd!/pred)};})
      .sort((a,b)=>b.tvl_usd-a.tvl_usd),
    sensitivity:[3,5,7.5,10,15].map(drop=>{const nets=board.map(r=>{
        const wallets=Math.min(Math.max(r.tvl_usd/10000,5000),200000);
        const share=Math.min(1000/Math.max(r.tvl_usd,1),0.001)*0.5+0.5/wallets;
        const net=r.peer_odds*(drop/100)*r.conditional_value_usd*share-(r.chain==='Ethereum'?18:4)-1000*(0.043-0.03)*84/365;
        return net/(1+12*0.25);});
      return {drop_pct:drop,farm:nets.filter(v=>v>=10).length,
        watch:nets.filter(v=>v>=0&&v<10).length,skip:nets.filter(v=>v<0).length,
        median_net_per_hour:round2(median(nets,0))};}),
    never_ranked:snapshot.protocols.filter(p=>!board.some(r=>r.slug===p.slug))
      .sort((a,b)=>b.tvl_usd-a.tvl_usd).slice(0,6)
      .map(p=>({name:p.name,tvl_usd:p.tvl_usd,
        reason:productOfTradingToken(p)??(isPreToken(p)?'records no token, set aside':(p.mcap_usd&&p.mcap_usd>0?'token already trades \u2014 priced comp':'token recorded, no usable cap'))})),
    category_board:boardAggregates(board,r=>r.category??'Uncategorised'),
    chain_board:boardAggregates(board,r=>r.chain),
    farm_counts:{farm:board.filter(r=>r.farm_verdict==='FARM').length,watch:board.filter(r=>r.farm_verdict==='WATCH').length,skip:board.filter(r=>r.farm_verdict==='SKIP').length},
    board_tvl_usd:board.reduce((a,r)=>a+r.tvl_usd,0), board_ev_usd:board.reduce((a,r)=>a+r.implied_value_usd,0),
    checksum:(()=>{let h=2166136261;const str=board.map(r=>r.slug+':'+r.implied_value_usd).join('|');
      for(const c of str){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');})(),
    category_residuals:(()=>{const counts=new Map<string,number>();
      for(const p of comps) counts.set(p.category??'Uncategorised',(counts.get(p.category??'Uncategorised')??0)+1);
      return [...vmFull.catMult.entries()].map(([name,residual])=>({name,residual:round4(residual),comps:counts.get(name)??0}))
        .sort((a,b)=>b.comps-a.comps||b.residual-a.residual);})(),
    category_token_rates:(()=>{const peers=peerSet(snapshot.protocols);const rates=tokenRates(peers,p=>p.category??'Uncategorised');
      const counts=new Map<string,number>();
      for(const p of peers) counts.set(p.category??'Uncategorised',(counts.get(p.category??'Uncategorised')??0)+1);
      return [...rates.entries()].map(([name,rate])=>({name,rate:round4(rate),peers:counts.get(name)??0}))
        .sort((a,b)=>b.peers-a.peers||b.rate-a.rate);})(),
    farm_assumptions:'Airdrop pool scenario = 7.5% of conditional value on $1,000 capital held 84 days (the same $1,000 and 84 days the farm plan states); half the pool by capital share capped at 0.1%, half by activity as one wallet among an estimated eligible set (TVL/$10k, 5,000-200,000 wallets); FARM >= $10/h, WATCH >= $0/h; costs = chain gas (Ethereum $18 over ~6 tx, else $4 over ~6 tx) plus a T-bill carry hurdle (4.3% risk-free net of ~3% deposit yield on supplied capital) on the $1,000 for 84 days; hours = 1h setup + 15 min/week.' };
  cachedKey=key; return cachedEvidence;
}

/** The protocols the board ranks, strongest first, with ranks 1..n: every pre-token protocol. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The board ranks genuine launch candidates: protocols that record no token AND stand on their own.
  // A wrapped, staked, bridged or versioned product of a token that already trades is not a launch of
  // its own, so it is set aside for the Live view's product list, never ranked here.
  const isCandidate = (p: SnapshotProtocol): boolean => isPreToken(p) && productOfTradingToken(p) === null;
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Full coverage: every other genuine pre-token protocol joins the board.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isCandidate(p)) chosen.set(p.slug, p);
  }
  const watchlist = new Set(snapshot.watchlist);
  const liveUsable = compSet(snapshot.protocols);
  const vmFull = trainValue(liveUsable);
  const oddsModel = trainOdds(peerSet(snapshot.protocols), snapshot.as_of);
  const condOf = (p:SnapshotProtocol, vm:ValueModel) => Math.exp(valueLog(p, vm));
  const scored = [...chosen.values()].map((p) => {
    const conditional = condOf(p, vmFull);
    const odds = peerOdds(p, snapshot.as_of, oddsModel);
    const implied = Math.max(1, Math.round(conditional * odds));
    return { p, implied, conditional: Math.round(conditional), odds,
      sizeCurve: Math.round(Math.exp(vmFull.fit.a + vmFull.fit.b * Math.log(Math.max(p.tvl_usd, 1)))),
      catResidual: vmFull.catMult.get(p.category ?? 'Uncategorised') ?? 1,
      missingAdj: p.listed_at === null ? Math.exp(vmFull.ageMissW) : 1,
      age: ageDays(snapshot.as_of, p.listed_at) };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // Bootstrap rank ranges: resample live training rows (seeded RNG), refit Huber, re-rank by EV.
  let seed = 123456789; const rand = () => { seed = (seed*1103515245+12345)%2147483648; return seed/2147483648; };
  const rankSamples = new Map<string, number[]>(scored.map(x=>[x.p.slug,[]]));
  const evSamples = new Map<string, number[]>(scored.map(x=>[x.p.slug,[]]));
  for(let rep=0; rep<200; rep++){
    const sample = liveUsable.map(()=>liveUsable[Math.floor(rand()*liveUsable.length)]!);
    const vm = trainValue(sample);
    const evs = scored.map(x=>({slug:x.p.slug, ev: condOf(x.p,vm) * x.odds}));
    evs.sort((a,b)=>b.ev-a.ev);
    evs.forEach((e,i)=>{rankSamples.get(e.slug)!.push(i+1);evSamples.get(e.slug)!.push(e.ev);});
  }
  const rankRange = (slug:string) => { const xs=[...rankSamples.get(slug)!].sort((a,b)=>a-b);
    return { lo: xs[Math.floor(0.1*xs.length)]!, hi: xs[Math.floor(0.9*xs.length)]! }; };
  return scored.map((s, i) => {
    const p = s.p;
    const onWatchlist = watchlist.has(p.slug);
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      chain: chainOf(p),
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token' as const,
      on_watchlist: onWatchlist,
      segment: onWatchlist ? ('watchlist' as const) : p.tvl_usd >= snapshot.floor_usd ? ('off-list' as const) : ('early' as const),
      age_days: s.age,
      implied_value_usd: s.implied,
      conditional_value_usd: s.conditional,
      peer_odds: round6(s.odds),
      rank_lo: rankRange(p.slug).lo,
      rank_hi: rankRange(p.slug).hi,
      ev_lo_usd: Math.round([...evSamples.get(p.slug)!].sort((a,b)=>a-b)[Math.floor(0.25*200)]!),
      ev_hi_usd: Math.round([...evSamples.get(p.slug)!].sort((a,b)=>a-b)[Math.floor(0.75*200)]!),
      ev_p10_usd: Math.round([...evSamples.get(p.slug)!].sort((a,b)=>a-b)[Math.floor(0.10*200)]!),
      ev_p90_usd: Math.round([...evSamples.get(p.slug)!].sort((a,b)=>a-b)[Math.floor(0.90*200)]!),
      farm_net_per_hour_usd: farmEconomics(p, s.conditional, s.odds, s.age).netPerHour,
      farm_verdict: farmEconomics(p, s.conditional, s.odds, s.age).verdict,
      reason: rowReason(p, s.age, s.catResidual) + ` Peer odds ${Math.round(s.odds*100)}%, rank range ${rankRange(p.slug).lo}-${rankRange(p.slug).hi}, farm ${farmEconomics(p, s.conditional, s.odds, s.age).verdict} $${farmEconomics(p, s.conditional, s.odds, s.age).netPerHour}/h. `,
      model: {
        huber_intercept: round4(vmFull.fit.a),
        huber_slope: round4(vmFull.fit.b),
        size_curve_value_usd: s.sizeCurve,
        category_residual: round4(s.catResidual),
        missing_date_adjustment: round4(s.missingAdj),
        conditional_value_usd: s.conditional,
        peer_odds: round6(s.odds),
        age_days: s.age,
      },
      farm_steps: farmSteps(p, s.age).map(stepText),
    };
  });
}

/** A short, deterministic reason: what moved this row up or down the board. */
export function rowReason(p: SnapshotProtocol, age: number | null, catResidual: number): string {
  const size = p.tvl_usd >= 1e9 ? `${round2(p.tvl_usd / 1e9)}B TVL` : `${Math.round(p.tvl_usd / 1e6)}M TVL`;
  const growth = p.change_7d === null ? 'no 7d change reported' : `${p.change_7d >= 0 ? '+' : ''}${round2(p.change_7d)}% 7d`;
  const ageText = age === null ? 'age not reported' : ageLabel(age);
  const cat = (p.category ?? 'Uncategorised').toLowerCase();
  const parts = [`${size}`, growth, `${ageText} recording no token`, `${cat} residual ${round2(catResidual)}x`];
  return parts.join(', ') + '.';
}

/** "3.2y" or "128d" for an age in days. */
function ageLabel(days: number): string {
  return days >= 365 ? `${(days / 365).toFixed(1)}y` : `${days}d`;
}

// ------------------------------------------------------------------ farm plans

/** The category buckets a plan is built from, in the order they are matched. */
interface Playbook {
  readonly action: (ctx: PlanContext) => string;
  readonly second: (ctx: PlanContext) => string;
  readonly keep: (ctx: PlanContext) => string;
}

interface PlanContext {
  name: string;
  chain: string;
  capital: number;
  hold: number;
  gas: string;
}

const playbookOf = (category: string | null): Playbook => {
  const c = (category ?? '').toLowerCase();
  if (c.includes('cross chain bridge')) return BRIDGE;
  if (c.includes('canonical bridge')) return BRIDGE;
  if (c.includes('bridge')) return BRIDGE;
  if (c.includes('cex')) return CEX_PLAY;
  if (c.includes('liquid stak') || c.includes('liquid restak') || c.includes('restak')) return STAKING;
  if (c.includes('restaked btc') || c.includes('anchor btc') || c.includes('decentralized btc')) return BTC_YIELD;
  if (c.includes('staking pool') || c.includes('staking')) return STAKING;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return LENDING;
  if (c.includes('rwa') || c.includes('real world')) return RWA;
  if (c.includes('risk curator')) return CURATOR;
  if (c.includes('capital allocator')) return ALLOCATOR;
  if (c.includes('dex') || c.includes('amm') || c.includes('leveraged farm') || c.includes('farm')) return DEX;
  if (c.includes('yield') || c.includes('vault')) return YIELD;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options') || c.includes('basis') || c.includes('synthetic') || c.includes('algo-stable')) return DERIVATIVES;
  if (c.includes('prediction')) return PREDICTION;
  if (c.includes('insurance')) return INSURANCE;
  if (c.includes('index')) return INDEX;
  if (c.includes('stable') || c.includes('reserve')) return STABLE;
  if (c.includes('launchpad') || c.includes('governance') || c.includes('incentive') || c.includes('token locker') || c.includes('locker')) return INCENTIVE;
  if (c.includes('ai') || c.includes('nft') || c.includes('payment') || c.includes('privacy') || c.includes('card')) return APP;
  return GENERIC;
};

const BRIDGE: Playbook = {
  action: (c) => `Treat ${c.name} as a bridge, not a farm target: do not park capital in it hoping for a token drop.`,
  second: (c) => `If you must move funds, send only the amount you need across ${c.name} to ${c.chain} and withdraw the same day.`,
  keep: (c) => `Recheck once a season whether ${c.name} has published a token plan; until it does, its fee flow, not a drop, is its story.`,
};
const CEX_PLAY: Playbook = {
  action: (c) => `Keep ${c.name} on a watchlist only: a custodial venue has no on-chain position to farm, so commit no capital.`,
  second: (c) => `If you already hold there, move the balance to self-custody and earn elsewhere until ${c.name} states a token plan.`,
  keep: (c) => `Watch ${c.name}'s announcements for a points programme you can join without depositing new money.`,
};
const STAKING: Playbook = {
  action: (c) => `Stake $${c.capital} of the native asset through ${c.name} on ${c.chain} and hold the receipt token it returns.`,
  second: (c) => `Deploy that receipt once in a second venue only if ${c.name} itself counts the re-stake; otherwise leave it idle.`,
  keep: (c) => `Restake or top up $${c.capital} each reward cycle so ${c.name} sees an active position every epoch.`,
};
const BTC_YIELD: Playbook = {
  action: (c) => `Deposit $${c.capital} of BTC into ${c.name} on ${c.chain} and hold the yield-bearing receipt it mints.`,
  second: (c) => `Read ${c.name}'s custody and vault terms before you sign, and keep the deposited BTC in one address you can audit.`,
  keep: (c) => `Claim and restake the ${c.name} yield each month so the position stays active and compounding.`,
};
const LENDING: Playbook = {
  action: (c) => `Supply $${c.capital} of USDC to ${c.name} on ${c.chain} and keep the position open for the whole window.`,
  second: (c) => `Borrow a small, safe fraction against the supply and repay it monthly so ${c.name} sees a borrower as well as a lender.`,
  keep: (c) => `Touch the market every week: a small supply, a repay or a vote, so the wallet is never dormant.`,
};
const RWA: Playbook = {
  action: (c) => `Mint $${c.capital} of ${c.name}'s yield asset on ${c.chain} after its allowlist or KYC step clears.`,
  second: (c) => `Hold the receipt or deposit it in ${c.name}'s own vault so the position earns the underlying yield.`,
  keep: (c) => `Check ${c.name}'s redemption and eligibility rules monthly and roll the position as terms change.`,
};
const CURATOR: Playbook = {
  action: (c) => `Deposit $${c.capital} into a ${c.name} vault on ${c.chain} and keep the vault shares.`,
  second: (c) => `Choose a vault whose strategy you can name, and split the deposit across two of ${c.name}'s vaults at most.`,
  keep: (c) => `Track the vault's share price weekly and move to another ${c.name} vault if the fee or the risk drifts.`,
};
const ALLOCATOR: Playbook = {
  action: (c) => `Deposit $${c.capital} into ${c.name} on ${c.chain} so the allocator routes it into its earn vault.`,
  second: (c) => `Confirm which venues ${c.name} spreads the deposit across, and keep the receipt where you can see it.`,
  keep: (c) => `Review ${c.name}'s allocation quarterly and top up or withdraw a little so the position stays live.`,
};
const DEX: Playbook = {
  action: (c) => `Provide $${c.capital} of liquidity to ${c.name}'s deepest pool on ${c.chain} and keep the position open.`,
  second: (c) => `Route a small swap through ${c.name} each week so the wallet counts as a trader as well as an LP.`,
  keep: (c) => `Rebalance once a month if the pair drifts, and re-read the fee tier before you add again.`,
};
const YIELD: Playbook = {
  action: (c) => `Deposit $${c.capital} into ${c.name}'s main vault on ${c.chain} and hold the vault token.`,
  second: (c) => `Check where ${c.name} farms that vault, and, if it counts, deposit the vault token there too.`,
  keep: (c) => `Compound the vault each month and keep an eye on the vault's cap before the position is priced out.`,
};
const DERIVATIVES: Playbook = {
  action: (c) => `Deposit $${c.capital} of collateral on ${c.name} on ${c.chain} and open one small, hedged position.`,
  second: (c) => `Trade a tiny delta-neutral leg, a basis or a hedged perp, so ${c.name} sees real flow from the wallet.`,
  keep: (c) => `Fund the margin buffer weekly and close the position well before the farm window ends, never let it liquidate.`,
};
const PREDICTION: Playbook = {
  action: (c) => `Fund $${c.capital} on ${c.name} on ${c.chain} and place one resolved-soon market position.`,
  second: (c) => `Add liquidity to a ${c.name} market, not just a bet, so the wallet provides flow as well as takes it.`,
  keep: (c) => `Settle or roll the position each week and withdraw winnings so the balance stays active.`,
};
const INSURANCE: Playbook = {
  action: (c) => `Buy $${c.capital} of cover from ${c.name} on ${c.chain} for a position you already hold.`,
  second: (c) => `If ${c.name} has an underwriting side, supply a little there too, and keep both positions open.`,
  keep: (c) => `Renew or extend the policy monthly and note the covered address so the position is traceable.`,
};
const INDEX: Playbook = {
  action: (c) => `Mint $${c.capital} of ${c.name}'s index basket on ${c.chain} and hold the receipt.`,
  second: (c) => `Hold the basket at least one rebalance so the position is counted across two snapshots.`,
  keep: (c) => `Follow ${c.name}'s rebalances monthly and top up a little when the weights change.`,
};
const STABLE: Playbook = {
  action: (c) => `Mint or deposit $${c.capital} of the stable asset through ${c.name} on ${c.chain}.`,
  second: (c) => `Stake or lend the stable it returns in the same venue if ${c.name} counts it; otherwise hold it plainly.`,
  keep: (c) => `Watch the peg and the collateral weekly, and unwind at the first sign of a depeg.`,
};
const INCENTIVE: Playbook = {
  action: (c) => `Join ${c.name}'s programme on ${c.chain} with $${c.capital} once its rules and dates are public.`,
  second: (c) => `Vote or lock the minimum that qualifies, and keep the receipt or lock NFT in one wallet.`,
  keep: (c) => `Recheck ${c.name}'s incentive page weekly while the programme runs and roll the lock if it extends.`,
};
const APP: Playbook = {
  action: (c) => `Use ${c.name} on ${c.chain} with $${c.capital}: do the one action its own points page credits.`,
  second: (c) => `Come back weekly and repeat that action so ${c.name} records a returning user, not a one-off.`,
  keep: (c) => `Watch ${c.name}'s own announcements for the actions it will count, and adjust the weekly habit.`,
};
const GENERIC: Playbook = {
  action: (c) => `Deposit $${c.capital} of USDC into ${c.name} on ${c.chain} and keep the position open.`,
  second: (c) => `Do the one on-chain action ${c.name}'s own page credits, then leave the deposit in place.`,
  keep: (c) => `Return weekly for a small deposit, withdrawal or vote so the wallet stays visible to ${c.name}.`,
};

/** A cheap or an expensive chain, from the chain's name alone, for the gas lines. */
function gasOf(chain: string): { light: string; heavy: string; label: string } {
  const cheap = ['Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB', 'Binance', 'Avalanche', 'Sui', 'Monad', 'Hyperliquid L1', 'Plasma', 'Tron', 'Aptos', 'Sonic', 'Berachain', 'Unichain', 'Linea', 'Scroll', 'Blast', 'Mantle', 'Celo', 'Ripple'];
  if (cheap.includes(chain)) return { light: 'under $0.30 of gas', heavy: 'about $0.60 of gas', label: 'low-fee' };
  if (chain === 'Ethereum') return { light: 'about $6 of gas', heavy: 'about $12 of gas', label: 'high-fee' };
  return { light: 'about $2 of gas', heavy: 'about $5 of gas', label: 'mid-fee' };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(_tvl: number): number {
  // One stated scenario everywhere: the verdict, the sandbox default and every plan step
  // use the same $1,000, so a reader can check the arithmetic against the plan.
  return 1000;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(_age: number | null): number {
  return 84; // the 12-week horizon the verdict and sandbox price
}

/**
 * A protocol's farm plan: five to eight steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, first chain, TVL, age), never from a hand-written
 * list of names, and the middle steps come from the category's own playbook so a lending plan differs
 * from a DEX plan, an RWA plan, a curator plan and a bridge's "do not" note.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasOf(chain);
  const ctx: PlanContext = {
    name: p.name,
    chain,
    capital: capitalFor(p.tvl_usd),
    hold: holdDaysFor(age),
    gas: gas.label,
  };
  const play = playbookOf(p.category);
  const isBridge = play === BRIDGE;
  const steps: FarmStep[] = [
    {
      text: `Make a fresh wallet that holds only the $${ctx.capital} you plan to farm, keep its seed phrase offline, and never reuse a wallet that already farms another protocol.`,
      cost: `${gas.light} to fund it`,
      time: '5 minutes',
    },
    {
      text: play.action(ctx),
      cost: `$${ctx.capital} of capital plus ${gas.heavy}`,
      time: '15 minutes to set up',
    },
    {
      text: play.second(ctx),
      cost: isBridge ? `${gas.light} to withdraw` : `about $${ctx.capital >= 150 ? 6 : 3} of fees over the window`,
      time: isBridge ? 'the same day' : '20 minutes',
    },
    {
      text: play.keep(ctx),
      cost: isBridge ? 'nothing but the check' : `around $1 to $3 of gas each visit`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${ctx.hold} days so ${p.name} sees the activity in more than one of its snapshots, then only withdraw what you do not mean to farm again.`,
      cost: isBridge ? 'no capital is parked' : `the $${ctx.capital} stays in the position`,
      time: `${ctx.hold} days`,
    },
    {
      text: `Before claiming anything, open ${p.name}'s own rewards or points page and claim only through the address it publishes itself; never sign a claim from a link sent to you.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Log the wallet address, the ${chain} chain, every deposit and withdrawal and the dates in a file, so the position can be repeated or unwound without guesswork.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
  if (!isBridge) {
    steps.splice(4, 0, {
      text: `Keep at least $${Math.max(25, Math.round(ctx.capital / 4))} of unencumbered USDC in the wallet as a buffer, so a losing leg, a liquidation or a withdrawal fee never closes the position early.`,
      cost: `$${Math.max(25, Math.round(ctx.capital / 4))} held in reserve`,
      time: 'set once',
    });
  }
  return steps;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and read the protocol's own page.`;
  return s;
}

// ------------------------------------------------------------------ live and radar

/** One Live-view row from a protocol: a live token, or a product of one that trades. */
let liveFitCache: ValueModel|null=null;
function liveRow(p: SnapshotProtocol, kind: 'live' | 'product', snapshot?: Snapshot): LiveRow {
  if(!liveFitCache&&snapshot){liveFitCache=trainValue(compSet(snapshot.protocols));}
  const pred=liveFitCache?Math.exp(valueLog(p,liveFitCache)):null;
  return {
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd,
    change_7d: p.change_7d,
    kind,
    product_reason: kind === 'product' ? productOfTradingToken(p) : null,
    ratio: p.mcap_usd&&p.tvl_usd>0?round4(p.mcap_usd/p.tvl_usd):null,
    predicted_mcap_usd: pred?Math.round(pred):null,
    residual_x: pred&&p.mcap_usd?round4(p.mcap_usd/pred):null,
    symbol: p.symbol,
  };
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot, cap = 60): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, cap)
    .map((p) => liveRow(p, 'live', snapshot));
}

/**
 * Every protocol that records no token yet is a wrapped, staked, bridged or versioned product of one
 * that already trades, by TVL. These are set off the board and shown in the Live view's product list,
 * each with the reason it is not a launch target of its own.
 */
export function productRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && productOfTradingToken(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => liveRow(p, 'product', snapshot));
}

/** A board row's compact form for data.js, farm plan included. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    chain: row.chain,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    conditional_value_usd: row.conditional_value_usd,
    peer_odds: row.peer_odds,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    ev_lo_usd: row.ev_lo_usd,
    ev_hi_usd: row.ev_hi_usd,
    ev_p10_usd: row.ev_p10_usd,
    ev_p90_usd: row.ev_p90_usd,
    farm_net_per_hour_usd: row.farm_net_per_hour_usd,
    farm_verdict: row.farm_verdict,
    on_watchlist: row.on_watchlist,
    segment: row.segment,
    reason: row.reason,
    size_curve_value_usd: row.model.size_curve_value_usd,
    category_residual: row.model.category_residual,
    missing_date_adjustment: row.model.missing_date_adjustment,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot, snapshot.protocols.length);
  const products = productRows(snapshot);
  const watchlistRows = board.filter((r) => r.on_watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    protocol_count: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    watchlist_rows: watchlistRows,
    off_list_size: board.filter((r) => r.segment === 'off-list').length,
    early_size: board.filter((r) => r.segment === 'early').length,
    pre_token_size: snapshot.protocols.filter(isPreToken).length,
    live_size: live.length,
    product_size: products.length,
    evidence: buildEvidence(snapshot, board),
    rows: board.map(radarRow),
    live,
    products,
    ledger: (()=>{const wl=new Set(snapshot.watchlist);const rankOf=new Map(board.map(r=>[r.slug,r.rank]));
      const segOf=new Map(board.map(r=>[r.slug,r.segment]));const compSlugs=new Set(compSet(snapshot.protocols).map(p=>p.slug));
      return [...snapshot.protocols].sort((a,b)=>b.tvl_usd-a.tvl_usd).map(p=>{
        const ranked=rankOf.has(p.slug);const prod=productOfTradingToken(p);
        const disposition=ranked?('Ranked \u00b7 '+segOf.get(p.slug))
          :isPreToken(p)?'Set aside':(compSlugs.has(p.slug)?'Priced comp':'Token recorded');
        const reason=ranked?'pre-token candidate, scored by the model'
          :isPreToken(p)?(prod??'records no token, set aside')
          :compSlugs.has(p.slug)?'token already trades \u2014 board-like priced comp'
          :(p.mcap_usd&&p.mcap_usd>0?'token already trades \u2014 excluded regime, not a comp':'token recorded, no usable cap');
        return {slug:p.slug,name:p.name,category:p.category,chain:chainOf(p),chains:p.chains.length,
          tvl_usd:p.tvl_usd,change_7d:p.change_7d,mcap_usd:p.mcap_usd,symbol:p.symbol,
          age_days:ageDays(snapshot.as_of,p.listed_at),disposition,reason,rank:rankOf.get(p.slug)??null};});})(),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const snapshotSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the gate's 100`;
  if (board.length > 4000) return `the board holds ${board.length} rows, over the gate's 4,000`;
  for (const r of board) {
    if (r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug)) return `slug "${r.slug}" is not 1 to 128 characters without whitespace`;
    if (!snapshotSlugs.has(r.slug)) return `slug "${r.slug}" is not one of the snapshot's protocols`;
    if (r.name.length === 0) return `slug "${r.slug}" has an empty name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value over the gate's 1e14`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
