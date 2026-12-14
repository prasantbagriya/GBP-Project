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
import urllib.request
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

    # 3. Require full profile name match (allowing optional trailing city/state tokens like 'sikar' when not in Maps title)
    city_optional = {"sikar", "rajasthan", "india"}
    core_target_tokens = target_tokens - city_optional
    if core_target_tokens and not core_target_tokens.issubset(title_tokens):
        return False

    if norm_title.startswith(norm_target):
        return True

    # Allow at most 2 extra descriptor tokens when core full-name words match without branch conflict
    if len(title_tokens - core_target_tokens) <= 2:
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


def reverse_geocode_locality(lat: float, lng: float) -> str:
    try:
        url = f"https://photon.komoot.io/reverse?lat={lat}&lon={lng}&limit=1"
        req = urllib.request.Request(url, headers={"User-Agent": "MapRankPro/1.0"})
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        features = data.get("features") or []
        if not features:
            return ""
        props = features[0].get("properties") or {}
        parts = [
            props.get("suburb") or props.get("district") or props.get("locality"),
            props.get("city") or props.get("county"),
            props.get("state"),
        ]
        deduped: List[str] = []
        for p in parts:
            if p and str(p).strip() and str(p).strip().lower() not in [d.lower() for d in deduped]:
                deduped.append(str(p).strip())
        return ", ".join(deduped)
    except Exception:
        return ""


def build_localized_query(keyword: str, locality: str, lat: float, lng: float) -> str:
    kw = keyword.strip()
    loc_label = locality or f"{lat:.5f}, {lng:.5f}"
    if re.search(r"\bnear\s+me\b", kw, re.I):
        return re.sub(r"\bnear\s+me\b", f"in {loc_label}", kw, flags=re.I)
    if locality:
        city_part = locality.split(",")[0].strip().lower()
        if city_part and city_part not in kw.lower():
            return f"{kw} in {locality}"
    return kw


def extract_results_from_tbm_map(body: str) -> List[Dict[str, Any]]:
    if body.startswith(")]}'"):
        parts = body.split("\n", 1)
        body = parts[1] if len(parts) > 1 else body[4:]

    data = json.loads(body)
    results = (
        data[0][1]
        if isinstance(data, list) and len(data) > 0 and isinstance(data[0], list) and len(data[0]) > 1 and isinstance(data[0][1], list)
        else []
    )

    items: List[Dict[str, Any]] = []
    seen = set()
    for entry in results:
        if not (isinstance(entry, list) and len(entry) > 14 and isinstance(entry[14], list)):
            continue
        place = entry[14]
        title = str(place[11]).strip() if len(place) > 11 and place[11] else ""
        if not title or title.lower() in seen:
            continue
        seen.add(title.lower())

        place_id = str(place[78]).strip() if len(place) > 78 and place[78] else ""
        rating_block = place[4] if len(place) > 4 and isinstance(place[4], list) else []
        rating = None
        reviews = None
        if len(rating_block) > 7 and rating_block[7] is not None:
            try:
                rating = float(rating_block[7])
            except (TypeError, ValueError):
                rating = None
        if len(rating_block) > 8 and rating_block[8] is not None:
            try:
                reviews = int(rating_block[8])
            except (TypeError, ValueError):
                reviews = None

        items.append({
            "rank": len(items) + 1,
            "title": title,
            "rating": rating,
            "reviews": reviews,
            "url": f"https://www.google.com/maps/place/?q=place_id:{place_id}" if place_id else "",
        })
        if len(items) >= 20:
            break

    return items


def scan_point_http(
    keyword: str,
    target_name: str,
    place_id: Optional[str],
    point: Dict[str, Any],
    locality: str,
) -> Dict[str, Any]:
    lat = float(point["lat"])
    lng = float(point["lng"])
    localized_query = build_localized_query(keyword, locality, lat, lng)
    encoded_kw = urllib.parse.quote_plus(localized_query)
    url = (
        f"https://www.google.com/search?tbm=map&hl=en&gl=in&q={encoded_kw}"
        f"&pb=!4m12!1m3!1d5000!2d{lng:.7f}!3d{lat:.7f}!2m3!1f0!2f0!3f0!3m2!1i1200!2i900!4f13.1!7i20!10b1"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        body = resp.read().decode("utf-8", errors="replace")

    listings = extract_results_from_tbm_map(body)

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
    parser.add_argument("--mode", choices=["auto", "playwright", "http"], default="auto", help="Scanner backend")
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

    use_playwright = False
    if args.mode in ("auto", "playwright"):
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as p:
                browser = launch_browser(p)
                browser.close()
            use_playwright = True
        except Exception as exc:
            if args.mode == "playwright":
                print(json.dumps({"success": False, "error": f"Playwright unavailable: {exc}"}))
                return 1
            use_playwright = False

    results: List[Dict[str, Any]] = []
    if use_playwright:
        try:
            from playwright.sync_api import sync_playwright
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
    else:
        center_pt = points[len(points) // 2]
        locality = reverse_geocode_locality(float(center_pt["lat"]), float(center_pt["lng"]))
        for idx, pt in enumerate(points):
            try:
                results.append(scan_point_http(keyword, business_name, place_id, pt, locality))
                if idx < len(points) - 1:
                    time.sleep(0.25)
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

    print(json.dumps({"success": True, "results": results}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
