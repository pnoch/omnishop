use super::{
    fetch_html, infer_stock_status, is_plausible_price, parse_price_from_text, parse_price_page,
    text_mentions_model, ScrapeResult,
};
use crate::scrapers::browser::fetch_with_browser;
use scraper::{Html, Selector};

pub async fn scrape(model: &str, use_browser: bool) -> Result<ScrapeResult, String> {
    let url = format!(
        "https://networkdevicesinc.com/search?q={}&currency=USD",
        urlencoding::encode(model)
    );
    // Browser-first with a plain fallback (mirrors mobile's resilient.ts
    // escalation): a browser failure must not lose the plain-HTML path.
    let html = if use_browser {
        match fetch_with_browser(&url, Some(".product-price, .price"), Some(30000)).await {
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

fn parse_shopify_cards(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    let document = Html::parse_document(html);
    let card_sel = Selector::parse(".ndi-product-card").map_err(|e| e.to_string())?;
    let title_sel = Selector::parse(".ndi-product-card__title").map_err(|e| e.to_string())?;
    let price_sel = Selector::parse(".ndi-product-card__price").map_err(|e| e.to_string())?;
    let soldout_sel =
        Selector::parse(".ndi-product-card__btn--soldout").map_err(|e| e.to_string())?;
    let actions_sel = Selector::parse(".ndi-product-card__actions").map_err(|e| e.to_string())?;
    let overlay_sel =
        Selector::parse(".ndi-product-card__overlay-link").map_err(|e| e.to_string())?;
    let mut saw_card = false;
    for card in document.select(&card_sel) {
        saw_card = true;
        let title = card
            .select(&title_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        if !model.trim().is_empty() && !text_mentions_model(&title, model) {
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
        let sold_out = card.select(&soldout_sel).next().is_some();
        let stock_status = if sold_out {
            "out_of_stock".to_string()
        } else {
            infer_stock_status(
                &card
                    .select(&actions_sel)
                    .next()
                    .map(|el| el.text().collect::<String>())
                    .unwrap_or_default(),
            )
        };
        let href = card
            .select(&title_sel)
            .next()
            .and_then(|el| el.value().attr("href"))
            .or_else(|| {
                card.select(&overlay_sel)
                    .next()
                    .and_then(|el| el.value().attr("href"))
            });
        let product_url = href
            .and_then(|h| reqwest::Url::parse(url).ok()?.join(h).ok())
            .map(|u| u.to_string())
            .unwrap_or_else(|| url.to_string());
        return Ok(ScrapeResult {
            price,
            currency: "USD".to_string(),
            stock_status,
            expected_date: None,
            url: product_url,
        });
    }
    if saw_card {
        Err(format!("No price found matching model {model}"))
    } else {
        Err("no product cards".to_string())
    }
}

fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    parse_shopify_cards(html, url, model).or_else(|_| {
        parse_price_page(
            html,
            url,
            model,
            "USD",
            ".product-price, .price, [data-product-price]",
            ".stock-status, .availability, .product-stock",
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CARDS: &str = r#"<ul class="ndi-collection__grid"><li>
      <div class="ndi-product-card ndi-product-card--soldout">
        <a class="ndi-product-card__overlay-link" href="/products/crs326-24s-2q-rm"></a>
        <div class="ndi-product-card__title-wrap">
          <a class="ndi-product-card__title" href="/products/crs326-24s-2q-rm">Mikrotik CRS326-24S+2Q+RM Switch</a>
        </div>
        <div class="ndi-product-card__prices">
          <span class="ndi-product-card__price">$635.00</span>
        </div>
        <div class="ndi-product-card__actions">
          <a class="ndi-product-card__btn ndi-product-card__btn--cart ndi-product-card__btn--soldout">Sold out</a>
        </div>
      </div>
    </li></ul>"#;

    #[test]
    fn reads_the_shopify_card_and_sold_out_status() {
        let r = parse_shopify_cards(
            CARDS,
            "https://networkdevicesinc.com/search?q=CRS326-24S%2B2Q%2BRM&currency=USD",
            "CRS326-24S+2Q+RM",
        )
        .expect("matching card");
        assert_eq!(r.price, 635.0);
        assert_eq!(r.stock_status, "out_of_stock");
        assert_eq!(
            r.url,
            "https://networkdevicesinc.com/products/crs326-24s-2q-rm"
        );
    }

    #[test]
    fn rejects_a_different_model() {
        assert!(parse_shopify_cards(
            CARDS,
            "https://networkdevicesinc.com/search",
            "CRS326-24G-2S+RM"
        )
        .is_err());
    }
}
