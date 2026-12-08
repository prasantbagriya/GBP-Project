#!/usr/bin/env python3
"""
MapRank Pro — Google Maps Local Rank Scanner (Python + Playwright).
Scans Google Maps search results at each geo-grid coordinate and returns
the target business rank and top competitors as JSON.
"""

import argparse
import json
import re
import sys
import time
import urllib.parse
from typing import Any, Dict, List, Optional


def normalize_text(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (value or "").lower())).strip()


BRANCH_QUALIFIERS = {
    "prime",
    "brainy",
    "piprali",
    "palwas",
    "jaipur",
    "cbse",
    "rbse",
    "nda",
    "upsc",
    "sainik",
    "hospital",
    "medical",
    "nursing",
    "guest",
    "lotus",
    "floreto",
    "college",
    "residential",
    "academy",
    "school",
    "pcp",
}

GENERIC_WORDS = {
    "sikar",
    "jaipur",
    "rajasthan",
    "india",
    "road",
    "campus",
    "branch",
    "school",
    "academy",
    "college",
    "hospital",
    "institute",
    "coaching",
    "center",
    "centre",
    "higher",
    "education",
    "world",
    "medical",
    "public",
    "english",
    "medium",
    "cbse",
    "rbse",
    "best",
    "top",
    "near",
    "and",
    "the",
    "for",
    "with",
    "of",
    "in",
    "by",
    "at",
    "house",
}


def matches_target(title: str, url: str, target_name: str, place_id: Optional[str]) -> bool:
    if place_id and place_id.strip() and place_id.strip() in (url or ""):
        return True

    norm_title = normalize_text(title)
    norm_target = normalize_text(target_name)
    if not norm_title or not norm_target:
        return False

    if norm_title == norm_target:
        return True

    title_tokens = set(norm_title.split())
    target_tokens = set(norm_target.split())

    # 1. Every core brand token (non-generic word like 'prince', 'pcp', 'floreto') MUST match
    brand_tokens = {w for w in target_tokens if len(w) > 1 and w not in GENERIC_WORDS}
    if brand_tokens and not brand_tokens.issubset(title_tokens):
        return False

    # 2. Reject if target and title have conflicting branch/institution qualifiers
    target_quals = target_tokens & BRANCH_QUALIFIERS
    title_quals = title_tokens & BRANCH_QUALIFIERS
    if target_quals and title_quals and not target_quals.issubset(title_quals):
        return False
    if target_quals and not title_quals:
        return False

    # 3. Require FULL profile name match (all words of target_name present, not partial 80%)
    if target_tokens and not target_tokens.issubset(title_tokens):
        return False

    if norm_title.startswith(norm_target):
        return True

    # Allow at most 2 extra descriptor tokens when 100% of full-name words match without branch conflict
    if len(title_tokens - target_tokens) <= 2:
        return True

    return False


def launch_browser(playwright_instance):
    launch_args = [
        "--disable-blink-features=AutomationControlled",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
    ]
    last_error = ""
    for channel in ("chrome", "msedge", None):
        try:
            kwargs: Dict[str, Any] = {"headless": True, "args": launch_args}
            if channel:
                kwargs["channel"] = channel
            return playwright_instance.chromium.launch(**kwargs)
        except Exception as exc:
            last_error = str(exc)
            continue
    raise RuntimeError(f"Unable to launch Chromium/Chrome/Edge via Playwright: {last_error}")


def extract_results_from_page(page) -> List[Dict[str, Any]]:
    js_extract = """
    () => {
        const cards = Array.from(document.querySelectorAll('div[role="feed"] > div, .Nv2PK'));
        const items = [];
        const seen = new Set();

        for (const card of cards) {
            const link = card.querySelector('a.hfpxzc') || card.querySelector('a[href*="/maps/place/"]');
            if (!link) continue;

            const title = (link.getAttribute('aria-label') || card.querySelector('.qBF1Pd, .fontHeadlineSmall')?.textContent || '').trim();
            if (!title || seen.has(title.toLowerCase())) continue;
            seen.add(title.toLowerCase());

            const url = link.getAttribute('href') || '';
            const ratingEl = card.querySelector('span.MW4etd');
            const reviewsEl = card.querySelector('span.UY7F9');

            let rating = null;
            if (ratingEl) {
                const parsed = parseFloat(ratingEl.textContent.trim().replace(',', '.'));
                if (!Number.isNaN(parsed)) rating = parsed;
            }

            let reviews = null;
            if (reviewsEl) {
                const digits = reviewsEl.textContent.replace(/[^0-9]/g, '');
                if (digits) reviews = parseInt(digits, 10);
            }

            items.push({
                rank: items.length + 1,
                title,
                rating,
                reviews,
                url
            });

            if (items.length >= 20) break;
        }
        return items;
    }
    """
    return page.evaluate(js_extract) or []


def scan_point(page, keyword: str, target_name: str, place_id: Optional[str], point: Dict[str, Any]) -> Dict[str, Any]:
    lat = float(point["lat"])
    lng = float(point["lng"])
    try:
        page.context.set_geolocation({"latitude": lat, "longitude": lng})
    except Exception:
        pass
    encoded_kw = urllib.parse.quote_plus(keyword)
    url = f"https://www.google.com/maps/search/{encoded_kw}/@{lat:.7f},{lng:.7f},15z?hl=en"

    page.goto(url, wait_until="domcontentloaded", timeout=30000)

    # Dismiss Google consent prompt if present
    try:
        consent_btn = page.locator('button:has-text("Accept all"), button:has-text("I agree")').first
        if consent_btn.is_visible(timeout=1500):
            consent_btn.click()
            time.sleep(1.0)
    except Exception:
        pass

    try:
        page.wait_for_selector('div[role="feed"], a.hfpxzc', timeout=10000)
    except Exception:
        pass

    # Scroll feed to load top 20 listings
    for _ in range(3):
        try:
            feed = page.locator('div[role="feed"]').first
            if feed.count() > 0:
                feed.evaluate("el => { el.scrollTop = el.scrollHeight; }")
                time.sleep(0.8)
        except Exception:
            break

    listings = extract_results_from_page(page)

    matched_rank: Optional[int] = None
    matched_title: Optional[str] = None
    matched_rating: Optional[float] = None
    matched_reviews: Optional[int] = None

    for item in listings:
        if matches_target(item.get("title", ""), item.get("url", ""), target_name, place_id):
            matched_rank = int(item["rank"])
            matched_title = item.get("title")
            matched_rating = item.get("rating")
            matched_reviews = item.get("reviews")
            break

    competitors = [
        {
            "rank": item["rank"],
            "title": item["title"],
            "rating": item["rating"],
            "reviews": item["reviews"],
        }
        for item in listings[:5]
    ]

    return {
        "row_idx": int(point["row_idx"]),
        "col_idx": int(point["col_idx"]),
        "lat": lat,
        "lng": lng,
        "rank": matched_rank,
        "matched_title": matched_title,
        "matched_rating": matched_rating,
        "matched_reviews": matched_reviews,
        "competitors": competitors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="MapRank Pro Google Maps Scanner")
    parser.add_argument("--input", required=False, help="Path to JSON input payload")
    args = parser.parse_args()

    try:
        if args.input:
            with open(args.input, "r", encoding="utf-8-sig") as fh:
                payload = json.load(fh)
        else:
            payload = json.loads(sys.stdin.read().lstrip("\ufeff"))
    except Exception as exc:
        print(json.dumps({"success": False, "error": f"Invalid input JSON: {exc}"}))
        return 1

    keyword = str(payload.get("keyword", "")).strip()
    business_name = str(payload.get("business_name", "")).strip()
    place_id = payload.get("place_id")
    points = payload.get("points", [])

    if not keyword or not business_name or not points:
        print(json.dumps({"success": False, "error": "Missing keyword, business_name, or points"}))
        return 1

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        print(json.dumps({"success": False, "error": f"Playwright not installed: {exc}"}))
        return 1

    results: List[Dict[str, Any]] = []
    try:
        with sync_playwright() as p:
            browser = launch_browser(p)
            context = browser.new_context(
                locale="en-US",
                viewport={"width": 1280, "height": 900},
                permissions=["geolocation"],
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
            )
            page = context.new_page()

            for pt in points:
                try:
                    results.append(scan_point(page, keyword, business_name, place_id, pt))
                except Exception as point_exc:
                    results.append({
                        "row_idx": int(pt["row_idx"]),
                        "col_idx": int(pt["col_idx"]),
                        "lat": float(pt["lat"]),
                        "lng": float(pt["lng"]),
                        "rank": None,
                        "matched_title": None,
                        "matched_rating": None,
                        "matched_reviews": None,
                        "competitors": [],
                        "error": str(point_exc),
                    })

            browser.close()
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        return 1

    print(json.dumps({"success": True, "results": results}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
