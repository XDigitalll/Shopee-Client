// Cotacao com varias rotas (produtos de paises diferentes no mesmo pedido): um grupo por rota, cada um com a sua
// moeda, cambio, transporte, taxas e prazo. O total e um so, em MZN, e o pagamento tambem.
// Nada e calculado aqui: os valores vem do backend (QuoteRouteGroupDTO); so se organiza para mostrar.

export type QuoteRouteGroup = {
  groupNo: number;
  routeId?: number | null;
  routeName?: string | null;
  origin?: string | null;
  destination?: string | null;
  estimatedDays?: string | null;
  currency?: string | null;
  exchangeRate?: number | string | null;
  productAmountOrigin?: number | string | null;
  productAmountMzn?: number | string | null;
  shippingFeeOrigin?: number | string | null;
  shippingFeeMzn?: number | string | null;
  customsType?: string | null;
  customsValue?: number | string | null;
  customsAmountMzn?: number | string | null;
  riskPercent?: number | string | null;
  riskAmountMzn?: number | string | null;
  sitePercent?: number | string | null;
  siteCommissionMzn?: number | string | null;
  totalMzn?: number | string | null;
  lineIds?: number[] | null;
};

/** Um produto ja preparado para mostrar dentro do seu grupo. */
export type RouteGroupProduct = {
  key: string | number;
  groupNo: number | null | undefined;
  title: string;
  store?: string | null;
  quantity: number;
  amountMzn: number | null;
  /** Preco na loja, na moeda da rota (ex.: "250,00 ZAR"). */
  unitOrigin?: string | null;
  link?: string | null;
  photo?: string | null;
};

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function sortedRouteGroups(groups: QuoteRouteGroup[] | null | undefined) {
  return (groups ?? []).filter(Boolean).slice().sort((a, b) => a.groupNo - b.groupNo);
}

/** "Africa do Sul -> Maputo" -> "Africa do Sul → Maputo". */
export function routeTitle(group: QuoteRouteGroup) {
  const name = group.routeName?.trim() || [group.origin, group.destination].filter(Boolean).join(" -> ") || `Rota ${group.groupNo}`;
  return name.replace(/\s*->\s*/g, " → ");
}

/** Prazo do grupo, como o backend o guarda ("10-15 dias"). */
export function arrivalLabel(days: string | null | undefined) {
  const clean = days?.trim();
  return clean ? `Chega em ${clean.replace("-", "–")}` : "Prazo a confirmar";
}

export function rateLabel(group: QuoteRouteGroup) {
  const rate = toNumber(group.exchangeRate);
  if (!group.currency || rate === null) return null;
  return `1 ${group.currency} = ${rate.toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} MT`;
}

function percent(value: unknown) {
  const number = toNumber(value);
  return number === null ? "" : ` (${number.toLocaleString("pt-MZ", { maximumFractionDigits: 2 })}%)`;
}

/** Custos do grupo (so os que existem), pela ordem em que o cliente os le. */
export function groupCostRows(group: QuoteRouteGroup, shippingLabel = "Transporte") {
  const rows = [
    { label: shippingLabel, amount: toNumber(group.shippingFeeMzn) },
    { label: group.customsType === "FIXED" ? "Alfândega" : `Alfândega${percent(group.customsValue)}`, amount: toNumber(group.customsAmountMzn) },
    { label: `Reserva de risco${percent(group.riskPercent)}`, amount: toNumber(group.riskAmountMzn) },
    { label: `Serviço ShopeeMz${percent(group.sitePercent)}`, amount: toNumber(group.siteCommissionMzn) },
  ];
  return rows.filter((row) => row.amount !== null && row.amount > 0) as { label: string; amount: number }[];
}

export function productsOfGroup(products: RouteGroupProduct[], groupNo: number) {
  return products.filter((product) => product.groupNo === groupNo);
}
