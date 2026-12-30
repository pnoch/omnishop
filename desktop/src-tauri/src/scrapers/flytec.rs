use super::{fetch_html, parse_price_page, us_offer, ScrapeResult};
use crate::scrapers::browser::fetch_with_browser;
use scraper::{Html, Selector};

pub async fn scrape(model: &str, use_browser: bool) -> Result<ScrapeResult, String> {
    let url = format!(
        "https://flyteccomputers.com/search.php?search_query={}",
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
    let document = Html::parse_document(html);
    let card_sel = Selector::parse("article.card, li.productCard").map_err(|e| e.to_string())?;
    let sku_sel = Selector::parse(".card-text--sku").map_err(|e| e.to_string())?;
    let prices = [
        "[data-product-price-without-tax]",
        ".price--withoutTax.price-primary",
    ];
    if document.select(&card_sel).next().is_none() {
        return parse_price_page(
            html,
            url,
            model,
            "USD",
            "[data-product-price-without-tax], .price--withoutTax.price-primary, .price-section--withoutTax, .price",
            ".card-section--availability, .button--disabled, .stock-status",
        );
    }
    let action_sel = Selector::parse(
        ".button--cardAdd, .button--disabled, .button--primary, input[type='submit'], input.button",
    )
    .map_err(|e| e.to_string())?;
    let availability_sel =
        Selector::parse(".card-section--availability").map_err(|e| e.to_string())?;
    let link_sel =
        Selector::parse("a.card-figure-link, .card-title a").map_err(|e| e.to_string())?;

    for card in document.select(&card_sel) {
        let sku = card
            .select(&sku_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        if !us_offer::sku_matches(&sku, model) {
            continue;
        }
        let Some(price) = us_offer::usd_price(card, &prices) else {
            continue;
        };
        let action = card.select(&action_sel).next();
        let action_text = action
            .map(|el| {
                format!(
                    "{} {}",
                    el.value().attr("value").unwrap_or(""),
                    el.text().collect::<String>()
                )
            })
            .unwrap_or_default();
        let disabled = action
            .map(|el| {
                el.value()
                    .attr("class")
                    .unwrap_or("")
                    .contains("button--disabled")
            })
            .unwrap_or(false)
            || action_text.to_lowercase().contains("unavailable")
            || action_text.to_lowercase().contains("sold out");
        let availability = card
            .select(&availability_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        let stock_status = if disabled {
            "out_of_stock".to_string()
        } else {
            us_offer::stock(&format!("{availability} {action_text}"))
        };
        let href = card
            .select(&link_sel)
            .next()
            .and_then(|el| el.value().attr("href"));
        return Ok(ScrapeResult {
            price,
            currency: "USD".to_string(),
            stock_status,
            expected_date: None,
            url: us_offer::product_url(
                url,
                href,
                &["flyteccomputers.com", "www.flyteccomputers.com"],
            ),
        });
    }
    Err("no matching product card".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_requires_exact_part_and_current_usd_price() {
        let url = "https://flyteccomputers.com/search";
        let parse = |part, price| {
            parse_html(
                &format!(
                    r#"<article class="card">
                      <p class="card-text--sku">Part: {part}</p><h4 class="card-title">ABC1</h4>
                      <a href="//evil.example/x" class="card-figure-link"></a>
                      <s class="price">$100</s><span data-product-price-without-tax>{price}</span>
                      <div class="card-section--availability">0 In Stock</div>
                    </article>"#
                ),
                url,
                "ABC1",
            )
        };
        let r = parse("ABC1", "$80").unwrap();
        assert_eq!(r.price, 80.0);
        assert_eq!(r.stock_status, "out_of_stock");
        assert_eq!(r.url, url);
        for part in ["ABC1+", "ABC1-US", "OTHER", ""] {
            assert!(parse(part, "$80").is_err());
        }
        for price in ["", "€80", "CA$80", "$80 CAD"] {
            assert!(parse("ABC1", price).is_err());
        }
    }

    const CARDS: &str = r#"<ul>
      <li class="productCard"><article class="card">
        <p class="card-text card-text--sku">Part: UP1302C-12</p>
        <span data-product-price-without-tax class="price">$59.00</span>
        <input class="button button--disabled" value="Unavailable" />
      </article></li>
      <li class="productCard"><article class="card">
        <p class="card-text card-text--sku">Part: CRS326-24S+2Q+RM</p>
        <span data-product-price-without-tax class="price">$561.89</span>
        <input class="button button--cardAdd" value="Add to Cart" />
        <a class="card-figure-link" href="/mikrotik-crs326-24s-2q-rm">Product</a>
      </article></li>
    </ul>"#;

    #[test]
    fn never_uses_rrp_as_current_price() {
        let generic = CARDS.replace("data-product-price-without-tax", "");
        assert!(parse_html(
            &generic,
            "https://flyteccomputers.com/x",
            "CRS326-24S+2Q+RM"
        )
        .is_err());
        let html = CARDS.replace(
            "data-product-price-without-tax class=\"price\"",
            "class=\"price price--rrp\"",
        );
        assert!(parse_html(&html, "https://flyteccomputers.com/x", "CRS326-24S+2Q+RM").is_err());
    }

    #[test]
    fn chooses_the_exact_sku_card_not_the_compatible_accessory() {
        let r = parse_html(
            CARDS,
            "https://flyteccomputers.com/search.php?search_query=CRS326-24S%2B2Q%2BRM",
            "CRS326-24S+2Q+RM",
        )
        .expect("matching card");
        assert_eq!(r.price, 561.89);
        assert_eq!(r.stock_status, "in_stock");
        assert_eq!(
            r.url,
            "https://flyteccomputers.com/mikrotik-crs326-24s-2q-rm"
        );
    }

    #[test]
    fn reads_unavailable_stock_from_the_exact_card() {
        let html = r#"<li class="productCard"><article class="card">
          <p class="card-text card-text--sku">Part: CRS326-24S+2Q+RM</p>
          <span data-product-price-without-tax class="price">$561.89</span>
          <input class="button button--disabled" value="Unavailable" />
        </article></li>"#;
        assert_eq!(
            parse_html(html, "https://flyteccomputers.com/x", "CRS326-24S+2Q+RM")
                .unwrap()
                .stock_status,
            "out_of_stock"
        );
    }
}
