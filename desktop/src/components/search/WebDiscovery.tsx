import { webQuery } from "../../../../shared/web-discovery";
import { useWebDiscovery } from "../../../../hooks/use-web-discovery";
import { externalLinkHandler } from "../../lib/open-external";
import { createTRPCClient } from "../../lib/trpc";
import { storage } from "../../storage";

export function WebDiscoveryPanel({ query }: { query: string }) {
  const text = webQuery(query);
  return text ? <WebSearch key={text} text={text} /> : null;
}

function WebSearch({ text }: { text: string }) {
  const { search, status, links, fallbacks, offers } = useWebDiscovery(
    text,
    (query) => createTRPCClient().products.searchWeb.mutate({ query }),
    storage.getSettings,
  );
  return (
    <section className="space-y-2">
      {offers.length > 0 && <h3>Distributor prices</h3>}
      {offers.map((row) => (
        <a
          key={row.url}
          className="block border-b py-2 break-words"
          href={row.url}
          onClick={externalLinkHandler(row.url)}
        >
          <strong>{row.title} ↗</strong>
          <div>{row.detail}</div>
          <small>{row.source}</small>
        </a>
      ))}
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <button
          type="button"
          className="border rounded-lg px-4 py-3 font-medium"
          onClick={() => void search()}
        >
          Search the web with Brave
        </button>
      )}
      {links.map((link) => (
        <a
          key={link.url}
          className="block border-b py-2 break-words"
          href={link.url}
          onClick={externalLinkHandler(link.url)}
        >
          <strong>{link.title}</strong>
          {link.priceLabel && <div>{link.priceLabel}</div>}
          <br />
          <span className="underline">{link.host} ↗</span>
        </a>
      ))}
      <div className="flex gap-4 flex-wrap">
        {fallbacks.map((link) => (
          <a
            key={link.url}
            className="underline py-2"
            href={link.url}
            onClick={externalLinkHandler(link.url)}
          >
            {link.title} ↗
          </a>
        ))}
      </div>
    </section>
  );
}
