use super::{infer_stock_status, is_plausible_price, parse_price_from_text};
use regex::Regex;
use scraper::{ElementRef, Selector};
use std::sync::LazyLock;

pub(super) fn sku_matches(value: &str, model: &str) -> bool {
    let value = value.trim();
    let part = match value.split_once(':') {
        Some((label, part))
            if matches!(
                label.trim().to_ascii_lowercase().as_str(),
                "sku" | "part" | "pn #"
            ) =>
        {
            part.trim()
        }
        _ => value,
    };
    !model.trim().is_empty() && part.eq_ignore_ascii_case(model.trim())
}

pub(super) fn title_matches(title: &str, model: &str) -> bool {
    let title = title.to_ascii_lowercase();
    let model = model.trim().to_ascii_lowercase();
    let Some((before, after)) = title.split_once(&model) else {
        return false;
    };
    static ACCESSORY: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"\b(for|compatible|replacement|accessor(?:y|ies)|power\s+supply|psu|adapter|cable|bracket|wall\s+mount|case|cover|bundle|kit)\b").unwrap()
    });
    !model.is_empty()
        && (before.is_empty() || before.ends_with(char::is_whitespace))
        && (after.is_empty() || after.starts_with(char::is_whitespace))
        && before.split_whitespace().all(|word| {
            matches!(
                word,
                "mikrotik"
                    | "ubiquiti"
                    | "unifi"
                    | "cloud"
                    | "core"
                    | "router"
                    | "switch"
                    | "networks"
            )
        })
        && !ACCESSORY.is_match(after)
}

pub(super) fn usd_price(card: ElementRef, selectors: &[&str]) -> Option<f64> {
    static USD: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
            r"(?i)^(?:(?:(?:USD?\s*)?\$|USD)\s*[0-9][0-9.,]*(?:\s*USD)?|[0-9][0-9.,]*\s*USD)$",
        )
        .unwrap()
    });
    static OLD: LazyLock<Selector> = LazyLock::new(|| {
        Selector::parse("s, del, strike, .price--rrp, .price--non-sale, .price-section--strike, .market-price, .regular-price, .old-price, .ndi-product-card__price--compare").unwrap()
    });
    for selector in selectors {
        let sel = Selector::parse(selector).ok()?;
        let mut prices = card.select(&sel).filter(|el| {
            !std::iter::once(*el)
                .chain(el.ancestors().filter_map(ElementRef::wrap))
                .any(|parent| OLD.matches(&parent))
        });
        let Some(el) = prices.next() else { continue };
        let text = el.text().collect::<String>();
        if prices.next().is_some() || !USD.is_match(text.trim()) {
            return None;
        }
        return parse_price_from_text(&text).filter(|p| is_plausible_price(*p));
    }
    None
}

pub(super) fn stock(text: &str) -> String {
    static ZERO: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)\b(?:0\s*(?:units?\s*)?(?:in stock|available)|(?:stock|available|qty|quantity)\s*:?\s*0)\b|^\s*0\s*$").unwrap()
    });
    if ZERO.is_match(text) {
        "out_of_stock".into()
    } else {
        infer_stock_status(text)
    }
}

pub(super) fn product_url(base: &str, href: Option<&str>, hosts: &[&str]) -> String {
    href.filter(|h| !h.trim().is_empty())
        .and_then(|h| reqwest::Url::parse(base).ok()?.join(h).ok())
        .filter(|u| {
            u.scheme() == "https"
                && u.username().is_empty()
                && u.password().is_none()
                && u.port().is_none()
                && u.host_str().is_some_and(|host| hosts.contains(&host))
        })
        .map(String::from)
        .unwrap_or_else(|| base.into())
}
