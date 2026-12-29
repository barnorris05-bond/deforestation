type Provider = "firecrawl" | "attio" | "leadmagic" | "millionverifier";

interface ProviderSpec {
  baseUrl: string;
  probe: (secret: string) => { url: string; headers: Record<string, string> };
}

const bearer = (url: string) => (secret: string) => ({ url, headers: { authorization: `Bearer ${secret}` } });

export const PROVIDERS: Record<Provider, ProviderSpec> = {
  firecrawl: { baseUrl: "https://api.firecrawl.dev", probe: bearer("https://api.firecrawl.dev/v1/team/credit-usage") },
  attio: { baseUrl: "https://api.attio.com", probe: bearer("https://api.attio.com/v2/self") },
  leadmagic: {
    baseUrl: "https://api.leadmagic.io",
    probe: (s) => ({ url: "https://api.leadmagic.io/credits", headers: { "x-api-key": s } }),
  },
  millionverifier: {
    baseUrl: "https://api.millionverifier.com",
    probe: (s) => ({ url: `https://api.millionverifier.com/api/v3/credits?api=${encodeURIComponent(s)}`, headers: {} }),
  },
};
