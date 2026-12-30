use super::{fetch_html, parse_price_page, us_offer, ScrapeResult};
use crate::scrapers::browser::fetch_with_browser;
use scraper::{ElementRef, Html, Selector};

pub async fn scrape(model: &str, use_browser: bool) -> Result<ScrapeResult, String> {
    let url = format!(
        "https://www.roc-noc.com/search.php?mode=search&substring={}",
        urlencoding::encode(model)
    );
    // Browser-first with a plain fallback (mirrors mobile's resilient.ts
    // escalation): a browser failure must not lose the plain-HTML path.
    let html = if use_browser {
        match fetch_with_browser(&url, None, Some(30000)).await {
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

/// Zero-based column index of an element among its element siblings.
fn column_index(el: &ElementRef) -> usize {
    el.prev_siblings()
        .filter(|n| n.value().is_element())
        .count()
}

/// The nearest ancestor (or self) that is a `<td>`, then its column index.
fn cell_column_index(el: &ElementRef) -> usize {
    let cell = std::iter::once(*el)
        .chain(el.ancestors().filter_map(ElementRef::wrap))
        .find(|n| n.value().name() == "td");
    match cell {
        Some(td) => column_index(&td),
        None => column_index(el),
    }
}

/// ROC-NOC's search results are a matrix table: each product is a column and
/// each attribute (title, SKU, price) is a row, so the shared card-based
/// `parse_price_page` cannot correlate a price with a product name. Find the
/// SKU column before considering titles, which can name compatible products.
fn parse_html(html: &str, url: &str, model: &str) -> Result<ScrapeResult, String> {
    static QUANTITY: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(r#"\.quantity\s*=\s*["']?([0-9]+)\b"#).unwrap()
    });
    let document = Html::parse_document(html);
    let table_sel = Selector::parse("table.products-table").map_err(|e| e.to_string())?;
    let title_sel = Selector::parse("a.product-title").map_err(|e| e.to_string())?;
    let sku_sel = Selector::parse(".sku").map_err(|e| e.to_string())?;
    let price_sel = Selector::parse("td.product-cell-price").map_err(|e| e.to_string())?;
    if document.select(&table_sel).next().is_none() {
        return parse_price_page(
            html,
            url,
            model,
            "USD",
            ".price, .product-price, td:contains('$')",
            ".stock, .availability, .product-stock, .stock-status",
        );
    }
    for table in document.select(&table_sel) {
        let target = if table.select(&sku_sel).next().is_some() {
            table
                .select(&sku_sel)
                .find(|el| us_offer::sku_matches(&el.text().collect::<String>(), model))
        } else {
            table
                .select(&title_sel)
                .find(|el| us_offer::title_matches(&el.text().collect::<String>(), model))
        };
        let Some(target) = target else { continue };
        let col = cell_column_index(&target);
        let href = table
            .select(&title_sel)
            .find(|a| cell_column_index(a) == col)
            .and_then(|a| a.attr("href"));
        for td in table.select(&price_sel) {
            if cell_column_index(&td) != col {
                continue;
            }
            let Some(price) = us_offer::usd_price(td, &[".price"]) else {
                continue;
            };
            let text = td.text().collect::<String>();
            let stock_status = match QUANTITY
                .captures(&text)
                .and_then(|m| m[1].parse::<u64>().ok())
            {
                Some(0) => "out_of_stock".into(),
                Some(_) => "in_stock".into(),
                None => us_offer::stock(&text),
            };
            return Ok(ScrapeResult {
                price,
                currency: "USD".to_string(),
                stock_status,
                expected_date: None,
                url: us_offer::product_url(url, href, &["www.roc-noc.com", "roc-noc.com"]),
            });
        }
    }
    Err("no matrix-table match".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explicit_sku_overrides_title_and_script_ids_are_never_prices() {
        let url = "https://www.roc-noc.com/search";
        let html = MATRIX
            .replacen(
                "</tr>",
                "</tr><tr><td class='sku'>SKU: ABC1+</td><td class='sku'>SKU: ABC1</td></tr>",
                1,
            )
            .replace("CRS326-24G-2S+RM", "ABC1")
            .replace(
                ".quantity = 0;",
                ".min_quantity = 1; products_data[933].quantity = 0;",
            );
        let r = parse_html(&html, url, "ABC1").unwrap();
        assert_eq!(r.price, 599.0);
        assert_eq!(r.stock_status, "out_of_stock");
        assert_eq!(
            r.url,
            "https://www.roc-noc.com/mikrotik/switch/CRS326-24Splus2QplusRM.html"
        );
        assert!(parse_html(&html.replace("SKU: ABC1</", "SKU: OTHER</"), url, "ABC1").is_err());
        for price in ["", "€599", "599 CAD"] {
            assert!(parse_html(&html.replace("$599.00", price), url, "ABC1").is_err());
        }
    }

    const MATRIX: &str = r#"<html><body>
      <table class="products products-table width-100"><tbody>
      <tr class="first product-name-row">
        <td class="highlight first product-cell"><a href="/mikrotik/switch/CRS326-24G-2SplusRM.html" class="product-title">Mikrotik Cloud Router Switch CRS326-24G-2S+RM complete 2 SFP+ cages</a></td>
        <td class="product-cell"><a href="/mikrotik/switch/CRS326-24Splus2QplusRM.html" class="product-title">Mikrotik Cloud Router Switch CRS326-24S+2Q+RM SFP switch</a></td>
      </tr>
      <tr class="first">
        <td class="highlight first product-cell product-cell-price"><div class="buy-now">
          <script>//<![CDATA[
          products_data[850].quantity = 78;
          //]]></script>
          <span class="price"><span class="currency">$209.00</span></span>
        </div></td>
        <td class="product-cell product-cell-price"><div class="buy-now">
          <script>//<![CDATA[
          products_data[933].quantity = 0;
          //]]></script>
          <span class="price"><span class="currency">$599.00</span></span>
        </div></td>
      </tr>
      </tbody></table></body></html>"#;

    #[test]
    fn matrix_table_reads_the_model_column_price() {
        let r = parse_html(MATRIX, "https://www.roc-noc.com/x", "CRS326-24G-2S+RM")
            .expect("matching column must parse");
        assert_eq!(r.price, 209.0);
        assert_eq!(r.stock_status, "in_stock");
    }

    #[test]
    fn matrix_table_reads_out_of_stock_in_another_column() {
        let r = parse_html(MATRIX, "https://www.roc-noc.com/x", "CRS326-24S+2Q+RM")
            .expect("matching column must parse");
        assert_eq!(r.price, 599.0);
        assert_eq!(r.stock_status, "out_of_stock");
    }

    #[test]
    fn matrix_table_errors_when_no_column_matches() {
        assert!(parse_html(MATRIX, "https://www.roc-noc.com/x", "CRS804-4DDQ-hRM").is_err());
    }
}
