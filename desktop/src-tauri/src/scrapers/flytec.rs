use super::{
    fetch_html, infer_stock_status, is_plausible_price, parse_price_from_text, parse_price_page,
    text_mentions_model, ScrapeResult,
};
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

fn parse_cards(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    let document = Html::parse_document(html);
    let card_sel = Selector::parse("article.card, li.productCard").map_err(|e| e.to_string())?;
    let sku_sel = Selector::parse(".card-text--sku").map_err(|e| e.to_string())?;
    let title_sel = Selector::parse(".card-title").map_err(|e| e.to_string())?;
    let price_sel = Selector::parse(
        "[data-product-price-without-tax], .price--withoutTax.price-primary, .price-section--withoutTax, .price",
    )
    .map_err(|e| e.to_string())?;
    let action_sel = Selector::parse(
        ".button--cardAdd, .button--disabled, .button--primary, input[type='submit'], input.button",
    )
    .map_err(|e| e.to_string())?;
    let availability_sel =
        Selector::parse(".card-section--availability").map_err(|e| e.to_string())?;
    let link_sel =
        Selector::parse("a.card-figure-link, .card-title a, a[href]").map_err(|e| e.to_string())?;

    for card in document.select(&card_sel) {
        let sku = card
            .select(&sku_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        let title = card
            .select(&title_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();
        let matched = if !sku.trim().is_empty() {
            text_mentions_model(&sku, model)
        } else {
            text_mentions_model(&title, model)
        };
        if !matched {
            continue;
        }
        let Some(price_el) = card.select(&price_sel).next() else {
            return Err(format!("No price found matching model {model}"));
        };
        let price_text = price_el.text().collect::<String>();
        let Some(price) = parse_price_from_text(&price_text) else {
            return Err(format!("Could not parse price: {price_text}"));
        };
        if !is_plausible_price(price) {
            return Err(format!("Implausible price: {price}"));
        }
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
            infer_stock_status(&format!("{availability} {action_text}"))
        };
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
            stock_status,
            expected_date: None,
            url: product_url,
        });
    }
    Err("no matching product card".to_string())
}

fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    parse_cards(html, url, model).or_else(|_| {
        parse_price_page(
            html,
            url,
            model,
            "USD",
            "[data-product-price-without-tax], .price--withoutTax.price-primary, .price-section--withoutTax, .price",
            ".card-section--availability, .button--disabled, .stock-status",
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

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
    fn chooses_the_exact_sku_card_not_the_compatible_accessory() {
        let r = parse_cards(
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
            parse_cards(html, "https://flyteccomputers.com/x", "CRS326-24S+2Q+RM")
                .unwrap()
                .stock_status,
            "out_of_stock"
        );
    }
}
