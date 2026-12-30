use super::{fetch_html, parse_price_page, us_offer, ScrapeResult};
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

fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    let document = Html::parse_document(html);
    let card_sel = Selector::parse(".product-miniature").map_err(|e| e.to_string())?;
    let stock_sel = Selector::parse(".js-sap-stock-total").map_err(|e| e.to_string())?;
    let stock_box = Selector::parse(".ps-sap-stock").map_err(|e| e.to_string())?;
    let link_sel = Selector::parse("a.product-miniature__link").map_err(|e| e.to_string())?;
    let mut saw_card = false;
    for card in document.select(&card_sel) {
        saw_card = true;
        let sku = card
            .value()
            .attr("data-sap-id-product")
            .unwrap_or("")
            .trim();
        if !us_offer::sku_matches(sku, model) {
            continue;
        }
        let Some(price) = us_offer::usd_price(card, &[".product-miniature__price"]) else {
            continue;
        };
        let stock_text = card
            .select(&stock_sel)
            .next()
            .or_else(|| card.select(&stock_box).next())
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        let href = card
            .select(&link_sel)
            .next()
            .and_then(|el| el.value().attr("href"));
        return Ok(ScrapeResult {
            price,
            currency: "USD".to_string(),
            stock_status: us_offer::stock(&stock_text),
            expected_date: None,
            url: us_offer::product_url(
                url,
                href,
                &["winncom.com", "www.winncom.com", "store.winncom.com"],
            ),
        });
    }
    if saw_card {
        Err(format!("No price found matching model {model}"))
    } else {
        parse_price_page(
            html,
            url,
            model,
            "USD",
            ".product-price, [data-product-price], [data-price-container], .price, td:contains('Sale Price')",
            ".stock, .availability, .stock-status, td:contains('In Stock')",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_requires_sap_id_and_uses_total_over_warehouses() {
        let url = "https://winncom.com/search";
        let parse = |part, price| {
            parse_html(
                &format!(
                    r#"<article class="product-miniature" data-sap-id-product="{part}">
                      ABC1 <span class="price">$90</span><span class="product-miniature__price">{price}</span>
                      <a class="product-miniature__link" href="https://store.winncom.com.evil.test/x"></a>
                      <div class="ps-sap-stock"><span class="js-sap-stock-total">0 In Stock</span>10 In Stock</div>
                    </article>"#
                ),
                url,
                "ABC1",
            )
        };
        let r = parse("ABC1", "$80,50").unwrap();
        assert_eq!(r.stock_status, "out_of_stock");
        assert_eq!(r.url, url);
        for part in ["", "ABC1+", "ABC1-NEW", "OTHER"] {
            assert!(parse(part, "$80").is_err());
        }
        for price in ["", "£80", "$80 AUD"] {
            assert!(parse("ABC1", price).is_err());
        }
    }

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
        let r = parse_html(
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
        assert!(parse_html(
            CARDS,
            "https://winncom.com/en/search?q=x",
            "CRS804-4DDQ-hRM"
        )
        .is_err());
    }
}
