use super::{fetch_html, parse_price_page, us_offer, ScrapeResult};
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

fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    static ACTIVE: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(
            r#"(?i)Shopify\.currency\s*=\s*\{[^}]*?["']?active["']?\s*:\s*["']([^"']+)"#,
        )
        .unwrap()
    });
    if ACTIVE
        .captures_iter(html)
        .any(|m| !m[1].eq_ignore_ascii_case("USD"))
    {
        return Err("Non-USD Shopify currency".into());
    }
    let document = Html::parse_document(html);
    let card_sel = Selector::parse(".ndi-product-card").map_err(|e| e.to_string())?;
    let title_sel = Selector::parse(".ndi-product-card__title").map_err(|e| e.to_string())?;
    let sku_sel = Selector::parse("[data-quote-sku], [data-sku], .ndi-product-card__sku")
        .map_err(|e| e.to_string())?;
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
        let sku = std::iter::once(card)
            .chain(card.select(&sku_sel))
            .find_map(|el| {
                el.attr("data-quote-sku")
                    .or_else(|| el.attr("data-sku"))
                    .map(str::to_owned)
                    .or_else(|| {
                        el.value()
                            .classes()
                            .any(|c| c == "ndi-product-card__sku")
                            .then(|| el.text().collect())
                    })
                    .filter(|s| !s.trim().is_empty())
            });
        let matches = match sku {
            Some(sku) => {
                us_offer::sku_matches(&sku, model)
                    || us_offer::sku_matches(&sku, &format!("{}-NEW", model.trim()))
            }
            None => {
                let title = title.to_ascii_lowercase();
                us_offer::title_matches(&title, model)
                    && title
                        .split_once(&model.trim().to_ascii_lowercase())
                        .is_some_and(|(_, suffix)| {
                            matches!(
                                suffix.trim(),
                                "" | "switch"
                                    | "router"
                                    | "access point"
                                    | "wireless access point"
                                    | "gateway"
                                    | "network switch"
                            )
                        })
            }
        };
        if !matches || model.trim().is_empty() {
            continue;
        }
        let Some(price) = us_offer::usd_price(
            card,
            &[
                ".ndi-product-card__price--sale",
                ".ndi-product-card__price--current",
                ".ndi-product-card__price",
            ],
        ) else {
            continue;
        };
        let sold_out = card
            .value()
            .classes()
            .any(|c| c == "ndi-product-card--soldout")
            || card.select(&soldout_sel).next().is_some();
        let stock_status = if sold_out {
            "out_of_stock".to_string()
        } else {
            us_offer::stock(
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
        return Ok(ScrapeResult {
            price,
            currency: "USD".to_string(),
            stock_status,
            expected_date: None,
            url: us_offer::product_url(
                url,
                href,
                &["networkdevicesinc.com", "www.networkdevicesinc.com"],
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
            ".product-price, .price, [data-product-price]",
            ".stock-status, .availability, .product-stock",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quote_sku_wins_and_title_alone_must_identify_product() {
        let url = "https://networkdevicesinc.com/search";
        let parse = |sku, title, price| {
            parse_html(
                &format!(
                    r#"<div class="ndi-product-card">
                      <a class="ndi-product-card__title" href="http://networkdevicesinc.com/x">{title}</a>
                      <span class="ndi-product-card__price">{price}</span>
                      <div class="ndi-product-card__actions">0 available Add to cart<a data-quote-sku="{sku}"></a></div>
                    </div><article class="card">ABC1 <span class="price">$100</span></article>"#
                ),
                url,
                "ABC1",
            )
        };
        let r = parse("ABC1-NEW", "Switch", "$80").unwrap();
        assert_eq!(r.price, 80.0);
        assert_eq!(r.url, url);
        assert_eq!(r.stock_status, "out_of_stock");
        for sku in ["ABC1+", "ABC1-USED", "OTHER"] {
            assert!(parse(sku, "MikroTik ABC1 Switch", "$80").is_err());
        }
        for title in [
            "ABC1+ Switch",
            "ABC1-US",
            "Power supply for ABC1",
            "ABC1 rack mount kit",
            "ABC1 Wall Mount",
            "ABC1 PSU",
        ] {
            assert!(parse("", title, "$80").is_err());
        }
        for price in ["", "21,901.00 ฿", "21901", "A$80", "$80 CAD", "$80 / €70"] {
            assert!(parse("ABC1", "ABC1", price).is_err());
        }
    }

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
    fn rejects_non_us_shopify_currency_even_with_dollars() {
        let html = format!(r#"<script>Shopify.currency = {{"active":"CAD"}};</script>{CARDS}"#);
        assert!(parse_html(
            &html,
            "https://networkdevicesinc.com/search",
            "CRS326-24S+2Q+RM"
        )
        .is_err());
    }

    #[test]
    fn reads_the_shopify_card_and_sold_out_status() {
        let r = parse_html(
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
        assert!(parse_html(
            CARDS,
            "https://networkdevicesinc.com/search",
            "CRS326-24G-2S+RM"
        )
        .is_err());
    }
}
