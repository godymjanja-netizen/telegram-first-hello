// Server-only BIN metadata lookup (public BIN databases, merged).
export type BinMeta = {
  scheme?: string;
  type?: string;
  level?: string;
  bank?: string;
  country?: string;
  country_code?: string;
};

async function binlist(bin: string): Promise<BinMeta | null> {
  try {
    const res = await fetch(`https://lookup.binlist.net/${bin}`, {
      headers: { "Accept-Version": "3" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const d: any = await res.json();
    return {
      scheme: d.scheme,
      type: d.type,
      level: d.brand,
      bank: d.bank?.name,
      country: d.country?.name,
      country_code: d.country?.alpha2,
    };
  } catch {
    return null;
  }
}

async function handyapi(bin: string): Promise<BinMeta | null> {
  try {
    const res = await fetch(`https://data.handyapi.com/bin/${bin}`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const d: any = await res.json();
    if (d.Status !== "SUCCESS") return null;
    return {
      scheme: d.Scheme,
      type: d.Type,
      level: d.CardTier,
      bank: d.Issuer,
      country: d.Country?.Name,
      country_code: d.Country?.A2,
    };
  } catch {
    return null;
  }
}

export async function lookupBinMeta(bin: string): Promise<BinMeta | null> {
  const [a, b] = await Promise.all([binlist(bin), handyapi(bin)]);
  if (!a && !b) return null;
  return {
    scheme: a?.scheme ?? b?.scheme,
    type: a?.type ?? b?.type,
    level: b?.level ?? a?.level,
    bank: a?.bank ?? b?.bank,
    country: a?.country ?? b?.country,
    country_code: a?.country_code ?? b?.country_code,
  };
}

export { parseBins } from "@/lib/bin-input";
