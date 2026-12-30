use super::{
    fetch_html, infer_stock_status, is_plausible_price, parse_price_from_text, parse_price_page,
    text_mentions_model, ScrapeResult,
};
use crate::scrapers::browser::fetch_with_browser;
use scraper::{Html, Selector};

pub async fn scrape(model: &str, use_browser: bool) -> Result<ScrapeResult, String> {
    let url = format!(
        "https://winncom.com/en/search?q={}",
        urlencoding::encode(model)
    );
    // Browser-first with a plain fallback (mirrors mobile's resilient.ts
    // escalation): a browser failure must not lose the plain-HTML path.
    let html = if use_browser {
        match fetch_with_browser(&url, Some(".product-link, .price"), Some(30000)).await {
            Ok(html) => html,
            Err(_) => fetch_html(&url, 3000)
                .await
                .map_err(|e| format!("Fetch failed: {}", e))?,
        }
    } else {
        fetch_html(&url, 3000)
            .await
            .map_err(|e| format!("Fetch failed: {}", e))?
    };
    parse_html(&html, &url, model)
}

fn parse_presta_cards(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    let document = Html::parse_document(html);
    let card_sel = Selector::parse("article.product-miniature").map_err(|e| e.to_string())?;
    let price_sel = Selector::parse(".product-miniature__price").map_err(|e| e.to_string())?;
    let stock_sel =
        Selector::parse(".js-sap-stock-total, .ps-sap-stock").map_err(|e| e.to_string())?;
    let link_sel = Selector::parse("a.product-miniature__link").map_err(|e| e.to_string())?;
    let mut saw_card = false;
    for card in document.select(&card_sel) {
        saw_card = true;
        let sku = card
            .value()
            .attr("data-sap-id-product")
            .unwrap_or("")
            .trim();
        if !sku.is_empty() && !text_mentions_model(sku, model) {
            continue;
        }
        let Some(price_el) = card.select(&price_sel).next() else {
            continue;
        };
        let price_text = price_el.text().collect::<String>();
        let Some(price) = parse_price_from_text(&price_text) else {
            continue;
        };
        if !is_plausible_price(price) {
            return Err(format!("Implausible price: {price}"));
        }
        let stock_text = card
            .select(&stock_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        let product_url = card
            .select(&link_sel)
            .next()
            .and_then(|el| el.value().attr("href"))
            .and_then(|href| reqwest::Url::parse(url).ok()?.join(href).ok())
            .map(|u| u.to_string())
            .unwrap_or_else(|| url.to_string());
        return Ok(ScrapeResult {
            price,
            currency: "USD".to_string(),
            stock_status: infer_stock_status(&stock_text),
            expected_date: None,
            url: product_url,
        });
    }
    if saw_card {
        Err(format!("No price found matching model {model}"))
    } else {
        Err("no product-miniature cards".to_string())
    }
}

fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    parse_presta_cards(html, url, model).or_else(|_| {
        parse_price_page(
            html,
            url,
            model,
            "USD",
            ".product-price, [data-product-price], [data-price-container], .price, td:contains('Sale Price')",
            ".stock, .availability, .stock-status, td:contains('In Stock')",
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CARDS: &str = r#"<section id="products">
      <article class="product-miniature js-product-miniature" data-sap-id-product="CRS326-24G-2S+RM">
        <a class="product-miniature__link" href="https://store.winncom.com/other-model"></a>
        <span class="product-miniature__price" aria-label="Price">$209,00</span>
      </article>
      <article class="product-miniature js-product-miniature" data-sap-id-product="CRS326-24S+2Q+RM">
        <a class="product-miniature__link" href="https://store.winncom.com/network-and-network-management-systems/43125-mikrotik-crs326-24s2qrm"></a>
        <span class="product-miniature__price" aria-label="Price">$533,11</span>
        <span class="js-sap-stock-total">19 In Stock</span>
      </article>
    </section>"#;

    #[test]
    fn reads_the_exact_model_card_and_product_url() {
        let r = parse_presta_cards(
            CARDS,
            "https://winncom.com/en/search?q=CRS326-24S%2B2Q%2BRM",
            "CRS326-24S+2Q+RM",
        )
        .expect("matching card");
        assert_eq!(r.price, 533.11);
        assert_eq!(r.stock_status, "in_stock");
        assert_eq!(
            r.url,
            "https://store.winncom.com/network-and-network-management-systems/43125-mikrotik-crs326-24s2qrm"
        );
    }

    #[test]
    fn rejects_a_different_model() {
        assert!(parse_presta_cards(
            CARDS,
            "https://winncom.com/en/search?q=x",
            "CRS804-4DDQ-hRM"
        )
        .is_err());
    }
}
