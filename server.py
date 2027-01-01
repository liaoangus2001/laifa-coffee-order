#!/usr/bin/env python3
"""
來發咖啡點餐系統後端伺服器（本機開發／店內區網用；純 Python 標準函式庫）
- 顧客端：http://localhost:8765/
- 員工端：http://localhost:8765/staff（預設員工密碼：8888，可用環境變數 LAIFA_STAFF_PIN 覆蓋）
"""

from __future__ import annotations

import json
import mimetypes
import os
import queue
import secrets
import sqlite3
import threading
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "orders.db"
PORT = int(os.environ.get("PORT", "8765"))
HOST = os.environ.get("HOST", "0.0.0.0")
STAFF_PIN = os.environ.get("LAIFA_STAFF_PIN", "8888")

TAKEOUT_DRINK_DISCOUNT = 20
MEMBER_ITEM_DISCOUNT = 10

VALID_STATUSES = {"pending", "preparing", "ready", "completed", "cancelled"}
VALID_CATEGORIES = {"black", "latte", "pour-over", "tea", "food", "dessert"}
STORE_PREFIXES = {
    "wall": ("來發咖啡城", "城"),
    "good": ("來發咖啡佳", "佳"),
    "ying": ("來發咖啡鶯", "鶯"),
    "lab": ("來發咖啡所", "所"),
    "shot": ("來發咖啡峽", "峽"),
}


def resolve_store_id(query: dict[str, list[str]]) -> str:
    raw = (query.get("store") or ["wall"])[0].strip().lower()
    return raw if raw in STORE_PREFIXES else "wall"

DEFAULT_DRINKS = [
    {"id": "classic-black", "category": "black", "name": "一般黑咖啡（美式）", "price": 80, "isDrink": True, "tag": "", "description": "自家烘焙義式配方，醇厚順口，尾韻帶有烘焙堅果與可可香。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["extra-shot"], "soldOut": False},
    {"id": "specialty-black", "category": "black", "name": "精品黑咖啡", "price": 100, "isDrink": True, "tag": "", "description": "選用淺中焙單品豆萃取，酸質明亮、香氣乾淨俐落。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["extra-shot"], "soldOut": False},
    {"id": "espresso-40", "category": "black", "name": "ESPRESSO（40cc）", "price": 80, "isDrink": True, "tag": "僅熱飲", "description": "細緻厚實咖啡油脂，濃縮焦糖甜感與飽滿風味。", "temps": ["hot"], "defaultTemp": "hot", "iceAdjustable": False, "sugarMode": "fixed", "fixedSugarLabel": "無糖", "allowAddons": [], "soldOut": False},
    {"id": "pingtung-lemon", "category": "black", "name": "屏東檸檬咖啡（西西里）", "price": 120, "isDrink": True, "tag": "招牌", "description": "屏東新鮮檸檬原汁結合濃縮咖啡，微酸甘甜、沁涼解膩。", "temps": ["iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "微糖", "allowAddons": ["extra-shot"], "soldOut": False},
    {"id": "dirty-coffee", "category": "black", "name": "冰髒咖啡 Dirty", "price": 110, "isDrink": True, "tag": "人氣", "description": "冰鎮鮮奶直上熱義式濃縮，大口飲下感受冷熱交錯的濃厚層次。", "temps": ["iced"], "defaultTemp": "iced", "iceAdjustable": False, "fixedIceLabel": "無冰塊（冰鎮鮮奶）", "sugarMode": "fixed", "fixedSugarLabel": "無糖", "allowAddons": ["oat-milk"], "soldOut": False},
    {"id": "classic-latte", "category": "latte", "name": "一般拿鐵", "price": 100, "isDrink": True, "tag": "", "description": "經典配方濃縮與小農鮮奶交融，奶泡綿密順滑。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "flat-white", "category": "latte", "name": "Flat White 澳白", "price": 100, "isDrink": True, "tag": "", "description": "濃縮比例更厚重，搭配薄層微奶泡，突顯咖啡本味。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "specialty-latte", "category": "latte", "name": "精品拿鐵", "price": 130, "isDrink": True, "tag": "", "description": "單品豆義式濃縮遇上鮮奶，帶出優雅果香與柔滑乳甜。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "brown-sugar-latte", "category": "latte", "name": "台灣黑糖拿鐵咖啡", "price": 120, "isDrink": True, "tag": "人氣", "description": "上層鋪滿台灣黑糖炙燒成薄脆糖片，焦香濃郁迷人。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "微甜（炙燒黑糖）", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "rose-salt-latte", "category": "latte", "name": "異國玫瑰海鹽拿鐵咖啡", "price": 120, "isDrink": True, "tag": "招牌", "description": "淡雅玫瑰花香點綴微鹹海鹽奶泡，溫柔細膩的店內人氣款。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "微糖", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "uji-matcha-coffee-latte", "category": "latte", "name": "日本宇治抹茶拿鐵咖啡", "price": 130, "isDrink": True, "tag": "", "description": "宇治抹茶、小農鮮奶與義式濃縮三重漸層，茶香與咖香並陳。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "甜度固定", "allowAddons": ["oat-milk"], "soldOut": False},
    {"id": "valrhona-mocha", "category": "latte", "name": "法芙娜可可拿鐵咖啡", "price": 150, "isDrink": True, "tag": "", "description": "法國法芙娜頂級可可粉調和濃縮與鮮奶，苦甜厚實。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "微苦甜固定", "allowAddons": ["oat-milk", "extra-shot"], "soldOut": False},
    {"id": "oatside-latte", "category": "latte", "name": "Oatside 燕麥奶拿鐵", "price": 120, "isDrink": True, "tag": "植物奶", "description": "以香濃 Oatside 燕麥奶取代鮮奶，麥香滑順無乳糖負擔。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "無糖", "allowAddons": ["extra-shot"], "soldOut": False},
    {"id": "drip-yirgacheffe", "category": "pour-over", "name": "衣索比亞 耶加雪菲", "price": 120, "isDrink": True, "tag": "淺焙", "description": "水洗處理｜白花茉莉、柑橘果酸、尾韻如檸檬紅茶般清甜。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "無糖", "allowAddons": [], "soldOut": False},
    {"id": "drip-costa-rica", "category": "pour-over", "name": "哥斯大黎加 音樂家系列", "price": 130, "isDrink": True, "tag": "淺中焙", "description": "葡萄乾蜜處理｜熟成莓果、蜂蜜甜香、口感圓潤飽滿。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "無糖", "allowAddons": [], "soldOut": False},
    {"id": "drip-guatemala", "category": "pour-over", "name": "瓜地馬拉 薇薇特南果", "price": 110, "isDrink": True, "tag": "中深焙", "description": "水洗處理｜烘烤杏仁、黑巧克力與焦糖甜感，厚實沉穩。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "無糖", "allowAddons": [], "soldOut": False},
    {"id": "uva-milk-tea", "category": "tea", "name": "斯里蘭卡烏瓦鮮奶茶", "price": 100, "isDrink": True, "tag": "", "description": "嚴選斯里蘭卡烏瓦紅茶現泡，結合小農鮮奶，茶香溫潤不澀。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "微糖", "allowAddons": ["oat-milk"], "soldOut": False},
    {"id": "honey-sencha-milk-tea", "category": "tea", "name": "日本蜂蜜煎茶鮮奶茶", "price": 110, "isDrink": True, "tag": "人氣", "description": "清雅日式煎茶調和天然蜂蜜與鮮奶，入口柔和回甘。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "蜂蜜微甜", "allowAddons": ["oat-milk"], "soldOut": False},
    {"id": "chamomile-milk-tea", "category": "tea", "name": "洋甘菊煎奶茶", "price": 110, "isDrink": True, "tag": "", "description": "舒緩洋甘菊花香揉合清爽煎茶與鮮奶，尾韻淡雅清香。", "temps": ["hot", "iced"], "defaultTemp": "hot", "iceAdjustable": True, "sugarMode": "adjustable", "defaultSugar": "微糖", "allowAddons": ["oat-milk"], "soldOut": False},
    {"id": "uji-matcha-aulait", "category": "tea", "name": "日本宇治抹茶歐蕾", "price": 110, "isDrink": True, "tag": "無咖啡", "description": "純粹宇治抹茶刷融小農鮮奶，微苦回甘、茶韻濃厚。", "temps": ["hot", "iced"], "defaultTemp": "iced", "iceAdjustable": True, "sugarMode": "fixed", "fixedSugarLabel": "甜度固定", "allowAddons": ["oat-milk"], "soldOut": False},
]

ADDON_PRICES = {"oat-milk": 20, "extra-shot": 20}
BLOCKED_FILES = {"server.py", "orders.db", "orders.db-journal", "orders.db-wal", "orders.db-shm"}

db_lock = threading.Lock()
sse_lock = threading.Lock()
sse_clients: set[queue.Queue[str]] = set()
staff_tokens: set[str] = set()


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with db_lock:
        conn = get_db()
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_no TEXT UNIQUE NOT NULL,
                receipt_token TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                business_date TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                dining_mode TEXT NOT NULL,
                table_no TEXT NOT NULL DEFAULT '',
                customer_name TEXT NOT NULL DEFAULT '',
                dining_label TEXT NOT NULL,
                is_member INTEGER NOT NULL DEFAULT 0,
                note TEXT NOT NULL DEFAULT '',
                items_json TEXT NOT NULL,
                subtotal INTEGER NOT NULL,
                takeout_discount INTEGER NOT NULL,
                member_discount INTEGER NOT NULL,
                total INTEGER NOT NULL,
                total_qty INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()
        conn.close()


def broadcast_event(event_name: str, payload: dict) -> None:
    message = f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
    with sse_lock:
        dead = []
        for q in sse_clients:
            try:
                q.put_nowait(message)
            except queue.Full:
                dead.append(q)
        for q in dead:
            sse_clients.discard(q)


def get_store_menu(store_id: str = "wall") -> dict:
    key = f"store_menu:{store_id}"
    with db_lock:
        conn = get_db()
        row = conn.execute(
            "SELECT value_json, updated_at FROM settings WHERE key = ?",
            (key,),
        ).fetchone()
        conn.close()
    if not row:
        return {
            "storeId": store_id,
            "items": [dict(d) for d in DEFAULT_DRINKS],
            "roastAvailability": {"淺焙": True, "中焙": True, "深焙": store_id != "ying"},
            "pourOverBeans": [],
            "pourOverNote": "",
            "dessertNote": "",
            "updatedAt": "",
        }
    data = json.loads(row["value_json"])
    data["storeId"] = store_id
    data["updatedAt"] = row["updated_at"]
    return data


def save_store_menu(store_id: str, payload: dict) -> dict:
    raw_items = payload.get("items")
    if not isinstance(raw_items, list):
        raise ValueError("菜單列表格式錯誤")

    clean_items = []
    for idx, it in enumerate(raw_items[:120]):
        name = str(it.get("name") or "").strip()[:50]
        if not name:
            continue
        category = str(it.get("category") or "black").strip()
        if category not in VALID_CATEGORIES:
            category = "black"
        is_drink = category not in ("dessert", "food")
        price = max(0, min(9999, int(it.get("price") or 0)))
        item_id = str(it.get("id") or f"item-{idx + 1}").strip()[:48]

        item_obj = {
            "id": item_id,
            "category": category,
            "name": name,
            "price": price,
            "isDrink": is_drink,
            "isCoffee": bool(it.get("isCoffee")) or category in ("black", "latte", "pour-over"),
            "tag": str(it.get("tag") or "").strip()[:14],
            "description": str(it.get("description") or "").strip()[:160],
            "soldOut": bool(it.get("soldOut")),
        }
        if isinstance(it.get("sizes"), list) and it.get("sizes"):
            item_obj["sizes"] = [{"label": str(s.get("label") or ""), "price": max(0, int(s.get("price") or 0))} for s in it["sizes"]]
        if isinstance(it.get("choices"), list) and it.get("choices"):
            item_obj["choices"] = [str(c) for c in it["choices"]]
            item_obj["choicesLabel"] = str(it.get("choicesLabel") or "口味選擇")
        if is_drink:
            temps = it.get("temps") if isinstance(it.get("temps"), list) and it.get("temps") else ["hot", "iced"]
            temps = [t for t in temps if t in ("hot", "iced")] or ["hot", "iced"]
            default_temp = it.get("defaultTemp") if it.get("defaultTemp") in temps else temps[0]
            addons = it.get("allowAddons") if isinstance(it.get("allowAddons"), list) else []
            item_obj.update(
                {
                    "temps": temps,
                    "defaultTemp": default_temp,
                    "iceAdjustable": bool(it.get("iceAdjustable", True)),
                    "fixedIceLabel": str(it.get("fixedIceLabel") or ""),
                    "sugarMode": "none" if item_obj["isCoffee"] else ("fixed" if it.get("sugarMode") == "fixed" else ("none" if it.get("sugarMode") == "none" else "adjustable")),
                    "defaultSugar": str(it.get("defaultSugar") or "無糖"),
                    "fixedSugarLabel": str(it.get("fixedSugarLabel") or "甜度固定"),
                    "allowAddons": [a for a in addons if a in ADDON_PRICES],
                    "roastSelectable": bool(it.get("roastSelectable")),
                }
            )
        elif category == "dessert":
            item_obj["canHeat"] = bool(it.get("canHeat"))
            item_obj["defaultHeat"] = "微烤加熱" if item_obj["canHeat"] else ""

        clean_items.append(item_obj)

    roast_avail = payload.get("roastAvailability") or {"淺焙": True, "中焙": True, "深焙": store_id != "ying"}
    raw_beans = payload.get("pourOverBeans") or []
    clean_beans = []
    if isinstance(raw_beans, list):
        for idx, b in enumerate(raw_beans[:30]):
            bname = str(b.get("name") or "").strip()[:50]
            if not bname:
                continue
            clean_beans.append(
                {
                    "id": str(b.get("id") or f"bean-{idx + 1}").strip()[:40],
                    "name": bname,
                    "roast": str(b.get("roast") or "").strip()[:12],
                    "price": max(0, min(9999, int(b.get("price") or 0))),
                    "note": str(b.get("note") or "").strip()[:120],
                    "soldOut": bool(b.get("soldOut")),
                }
            )
    pour_over_note = str(payload.get("pourOverNote") or "").strip()[:140]
    dessert_note = str(payload.get("dessertNote") or "").strip()[:140]
    now_str = datetime.now().strftime("%Y/%m/%d %H:%M")
    menu_data = {
        "storeId": store_id,
        "items": clean_items,
        "roastAvailability": roast_avail,
        "pourOverBeans": clean_beans,
        "pourOverNote": pour_over_note,
        "dessertNote": dessert_note,
        "updatedAt": now_str,
    }
    key = f"store_menu:{store_id}"
    with db_lock:
        conn = get_db()
        conn.execute(
            """
            INSERT INTO settings (key, value_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
            """,
            (
                key,
                json.dumps(
                    {
                        "items": clean_items,
                        "roastAvailability": roast_avail,
                        "pourOverBeans": clean_beans,
                        "pourOverNote": pour_over_note,
                        "dessertNote": dessert_note,
                    },
                    ensure_ascii=False,
                ),
                now_str,
            ),
        )
        conn.commit()
        conn.close()

    broadcast_event("menu_updated", menu_data)
    return menu_data


def row_to_order(row: sqlite3.Row, include_token: bool = False) -> dict:
    order = {
        "id": row["id"],
        "orderNo": row["order_no"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "businessDate": row["business_date"],
        "status": row["status"],
        "diningMode": row["dining_mode"],
        "tableNo": row["table_no"],
        "customerName": row["customer_name"],
        "diningLabel": row["dining_label"],
        "isMember": bool(row["is_member"]),
        "note": row["note"],
        "items": json.loads(row["items_json"]),
        "totals": {
            "subtotal": row["subtotal"],
            "takeoutDiscount": row["takeout_discount"],
            "memberDiscount": row["member_discount"],
            "total": row["total"],
            "totalQty": row["total_qty"],
        },
    }
    if include_token:
        order["receiptToken"] = row["receipt_token"]
    return order


def next_order_no(conn: sqlite3.Connection, store_id: str, business_date: str) -> str:
    _, prefix = STORE_PREFIXES.get(store_id, ("來發咖啡", "LF"))
    row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM orders WHERE business_date = ? AND order_no LIKE ?",
        (business_date, f"{prefix}-%"),
    ).fetchone()
    seq = (row["cnt"] if row else 0) + 1
    while True:
        candidate = f"{prefix}-{seq:03d}"
        exists = conn.execute(
            "SELECT 1 FROM orders WHERE order_no = ?", (candidate,)
        ).fetchone()
        if not exists:
            return candidate
        seq += 1


def create_order(store_id: str, payload: dict) -> dict:
    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ValueError("點餐單至少需包含一個品項")

    dining_mode = "takeout" if payload.get("diningMode") == "takeout" else "dine-in"
    table_no = str(payload.get("tableNo") or "A1").strip()[:20]
    customer_name = str(payload.get("customerName") or "").strip()[:20]
    order_note = str(payload.get("note") or "").strip()[:80]

    store_menu = get_store_menu(store_id)
    menu_map = {it["id"]: it for it in store_menu.get("items", [])}

    dining_label = (
        f"內用（桌號 {table_no}）"
        if dining_mode == "dine-in"
        else (f"外帶（{customer_name}）" if customer_name else "外帶")
    )

    normalized_items = []
    subtotal = 0
    takeout_discount = 0
    total_qty = 0

    for entry in raw_items:
        item_id = str(entry.get("itemId") or "")
        catalog_item = menu_map.get(item_id)
        if not catalog_item:
            raise ValueError(f"品項目前未供應：{item_id}")
        if catalog_item.get("soldOut"):
            raise ValueError(f"「{catalog_item['name']}」今日已售完")

        qty = int(entry.get("qty") or 0)
        if qty < 1 or qty > 30:
            raise ValueError("單品數量須介於 1 至 30 之間")

        addons = entry.get("addons") or []
        if not isinstance(addons, list):
            addons = []
        valid_addons = [a for a in addons if a in ADDON_PRICES]
        addons_sum = sum(ADDON_PRICES[a] for a in valid_addons)

        unit_base = int(catalog_item["price"]) + addons_sum
        line_total = unit_base * qty

        subtotal += line_total
        total_qty += qty
        if catalog_item.get("isDrink") and dining_mode == "takeout":
            takeout_discount += TAKEOUT_DRINK_DISCOUNT * qty

        normalized_items.append(
            {
                "itemId": item_id,
                "name": catalog_item["name"],
                "isDrink": bool(catalog_item.get("isDrink")),
                "spec": str(entry.get("spec") or "").strip()[:80],
                "note": str(entry.get("note") or "").strip()[:60],
                "qty": qty,
                "unitPrice": unit_base,
                "lineTotal": line_total,
            }
        )

    total = max(0, subtotal - takeout_discount)
    now = datetime.now()
    created_at = now.strftime("%Y/%m/%d %H:%M:%S")
    business_date = now.strftime("%Y-%m-%d")
    receipt_token = secrets.token_urlsafe(16)

    with db_lock:
        conn = get_db()
        order_no = next_order_no(conn, store_id, business_date)
        conn.execute(
            """
            INSERT INTO orders (
                order_no, receipt_token, created_at, updated_at, business_date,
                status, dining_mode, table_no, customer_name, dining_label,
                is_member, note, items_json, subtotal, takeout_discount,
                member_discount, total, total_qty
            ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order_no,
                receipt_token,
                created_at,
                created_at,
                business_date,
                dining_mode,
                table_no,
                customer_name,
                dining_label,
                0,
                order_note,
                json.dumps(normalized_items, ensure_ascii=False),
                subtotal,
                takeout_discount,
                0,
                total,
                total_qty,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM orders WHERE order_no = ?", (order_no,)).fetchone()
        conn.close()

    staff_order = row_to_order(row, include_token=False)
    staff_order["storeId"] = store_id
    customer_order = row_to_order(row, include_token=True)
    customer_order["storeId"] = store_id
    broadcast_event("new_order", staff_order)
    return customer_order


class LaifaHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} {format % args}")

    def send_json(self, status: int, data: dict | list) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 300_000:
            raise ValueError("請求內容無效或過大")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def is_staff_authorized(self, query: dict[str, list[str]]) -> bool:
        auth = self.headers.get("Authorization", "")
        token = ""
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
        elif "token" in query and query["token"]:
            token = query["token"][0].strip()
        return bool(token) and token in staff_tokens

    def serve_static_file(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/") or "index.html"
        target = (BASE_DIR / clean).resolve()
        if BASE_DIR not in target.parents and target != BASE_DIR:
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return
        if target.name in BLOCKED_FILES or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        content = target.read_bytes()
        mime, _ = mimetypes.guess_type(str(target))
        if not mime:
            mime = "application/octet-stream"
        if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
            mime = f"{mime}; charset=utf-8"

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path in ("/", "/index.html"):
            self.serve_static_file("index.html")
            return

        if path in ("/staff", "/staff/", "/staff.html"):
            self.serve_static_file("staff.html")
            return

        if path == "/api/menu":
            store_id = resolve_store_id(query)
            self.send_json(HTTPStatus.OK, get_store_menu(store_id))
            return

        if path.startswith("/api/orders/") and path.endswith("/status"):
            parts = path.strip("/").split("/")
            if len(parts) == 4:
                order_no = parts[2]
                token = (query.get("token") or [""])[0]
                with db_lock:
                    conn = get_db()
                    row = conn.execute(
                        "SELECT * FROM orders WHERE order_no = ? AND receipt_token = ?",
                        (order_no, token),
                    ).fetchone()
                    conn.close()
                if not row:
                    self.send_json(HTTPStatus.NOT_FOUND, {"error": "查無此訂單"})
                    return
                self.send_json(HTTPStatus.OK, row_to_order(row, include_token=False))
                return

        if path == "/api/staff/orders":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            store_id = resolve_store_id(query)
            _, prefix = STORE_PREFIXES.get(store_id, ("來發咖啡", "LF"))
            scope = (query.get("scope") or ["today"])[0]
            today = datetime.now().strftime("%Y-%m-%d")
            with db_lock:
                conn = get_db()
                if scope == "all":
                    rows = conn.execute(
                        "SELECT * FROM orders WHERE order_no LIKE ? ORDER BY id DESC LIMIT 200",
                        (f"{prefix}-%",),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        "SELECT * FROM orders WHERE business_date = ? AND order_no LIKE ? ORDER BY id DESC",
                        (today, f"{prefix}-%"),
                    ).fetchall()
                conn.close()
            self.send_json(HTTPStatus.OK, {"orders": [row_to_order(r) for r in rows]})
            return

        if path == "/api/staff/events":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "未授權的連線"})
                return
            self.handle_sse()
            return

        self.serve_static_file(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/orders":
            query = parse_qs(parsed.query)
            store_id = resolve_store_id(query)
            try:
                payload = self.read_json_body()
                order = create_order(store_id, payload)
            except (ValueError, json.JSONDecodeError) as exc:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            except Exception as exc:
                self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"建立訂單失敗：{exc}"})
                return
            self.send_json(HTTPStatus.CREATED, order)
            return

        if path == "/api/staff/login":
            try:
                payload = self.read_json_body()
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "請輸入員工密碼"})
                return
            pin = str(payload.get("pin") or "").strip()
            if pin != STAFF_PIN:
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "員工密碼錯誤，請重新輸入"})
                return
            token = secrets.token_urlsafe(24)
            staff_tokens.add(token)
            self.send_json(HTTPStatus.OK, {"token": token})
            return

        if path == "/api/staff/logout":
            auth = self.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                staff_tokens.discard(auth[7:].strip())
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到 API 路徑"})

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/api/staff/menu":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            store_id = resolve_store_id(query)
            try:
                payload = self.read_json_body()
                saved = save_store_menu(store_id, payload)
            except (ValueError, json.JSONDecodeError) as exc:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            self.send_json(HTTPStatus.OK, saved)
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到 API 路徑"})

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path.startswith("/api/staff/orders/"):
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            order_no = path.rsplit("/", 1)[-1]
            try:
                payload = self.read_json_body()
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "無效的請求格式"})
                return

            now_str = datetime.now().strftime("%Y/%m/%d %H:%M:%S")
            with db_lock:
                conn = get_db()
                row = conn.execute("SELECT * FROM orders WHERE order_no = ?", (order_no,)).fetchone()
                if not row:
                    conn.close()
                    self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到該筆訂單"})
                    return

                new_status = row["status"]
                if "status" in payload:
                    cand = str(payload.get("status") or "").strip()
                    if cand not in VALID_STATUSES:
                        conn.close()
                        self.send_json(HTTPStatus.BAD_REQUEST, {"error": "無效的訂單狀態"})
                        return
                    new_status = cand

                new_dining_mode = (
                    "takeout"
                    if payload.get("diningMode", row["dining_mode"]) == "takeout"
                    else "dine-in"
                )
                new_table_no = str(payload.get("tableNo", row["table_no"]) or "").strip()[:20]
                new_customer_name = str(payload.get("customerName", row["customer_name"]) or "").strip()[:20]
                new_dining_label = (
                    f"內用（桌號 {new_table_no or 'A1'}）"
                    if new_dining_mode == "dine-in"
                    else (f"外帶（{new_customer_name}）" if new_customer_name else "外帶")
                )
                new_is_member = bool(payload["isMember"]) if "isMember" in payload else bool(row["is_member"])
                new_note = str(payload.get("note", row["note"]) or "").strip()[:100]

                # 允許員工修改品項明細（增刪品項、數量、規格、備註、單價）
                if "items" in payload:
                    raw_items = payload.get("items")
                    if not isinstance(raw_items, list) or len(raw_items) == 0:
                        conn.close()
                        self.send_json(HTTPStatus.BAD_REQUEST, {"error": "訂單至少須保留一項餐點（若要整筆移除請使用刪除訂單）"})
                        return
                    clean_items = []
                    for it in raw_items:
                        qty = max(1, min(50, int(it.get("qty") or 1)))
                        unit_price = max(0, min(9999, int(it.get("unitPrice") or 0)))
                        clean_items.append(
                            {
                                "itemId": str(it.get("itemId") or ""),
                                "name": str(it.get("name") or "").strip()[:50] or "自訂品項",
                                "isDrink": bool(it.get("isDrink", True)),
                                "spec": str(it.get("spec") or "").strip()[:100],
                                "note": str(it.get("note") or "").strip()[:80],
                                "qty": qty,
                                "unitPrice": unit_price,
                                "lineTotal": unit_price * qty,
                            }
                        )
                else:
                    clean_items = json.loads(row["items_json"])

                subtotal = sum(int(it.get("lineTotal", int(it.get("unitPrice", 0)) * int(it.get("qty", 1)))) for it in clean_items)
                total_qty = sum(int(it.get("qty", 1)) for it in clean_items)
                drink_qty = sum(int(it.get("qty", 1)) for it in clean_items if it.get("isDrink", True))
                req_store = resolve_store_id(query)
                takeout_unit = 0 if req_store == "ying" else TAKEOUT_DRINK_DISCOUNT
                takeout_discount = (drink_qty * takeout_unit) if new_dining_mode == "takeout" else 0
                discount_units = drink_qty if req_store == "ying" else total_qty
                member_discount = (discount_units * MEMBER_ITEM_DISCOUNT) if new_is_member else 0
                total = max(0, subtotal - takeout_discount - member_discount)

                conn.execute(
                    """
                    UPDATE orders
                    SET status = ?, dining_mode = ?, table_no = ?, customer_name = ?,
                        dining_label = ?, is_member = ?, note = ?, items_json = ?,
                        subtotal = ?, takeout_discount = ?, member_discount = ?,
                        total = ?, total_qty = ?, updated_at = ?
                    WHERE order_no = ?
                    """,
                    (
                        new_status,
                        new_dining_mode,
                        new_table_no,
                        new_customer_name,
                        new_dining_label,
                        1 if new_is_member else 0,
                        new_note,
                        json.dumps(clean_items, ensure_ascii=False),
                        subtotal,
                        takeout_discount,
                        member_discount,
                        total,
                        total_qty,
                        now_str,
                        order_no,
                    ),
                )
                conn.commit()
                updated_row = conn.execute("SELECT * FROM orders WHERE order_no = ?", (order_no,)).fetchone()
                conn.close()

            updated = row_to_order(updated_row)
            updated["storeId"] = resolve_store_id(query)
            broadcast_event("order_updated", updated)
            self.send_json(HTTPStatus.OK, updated)
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到 API 路徑"})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path.startswith("/api/staff/orders/"):
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            order_no = path.rsplit("/", 1)[-1]
            with db_lock:
                conn = get_db()
                cur = conn.execute("DELETE FROM orders WHERE order_no = ?", (order_no,))
                conn.commit()
                conn.close()
            if cur.rowcount == 0:
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到該筆訂單"})
                return
            broadcast_event("order_deleted", {"orderNo": order_no, "storeId": resolve_store_id(query)})
            self.send_json(HTTPStatus.OK, {"deleted": True, "orderNo": order_no})
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到 API 路徑"})

    def handle_sse(self) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

        client_queue: queue.Queue[str] = queue.Queue(maxsize=100)
        with sse_lock:
            sse_clients.add(client_queue)

        try:
            self.wfile.write(b"event: connected\ndata: {\"ok\":true}\n\n")
            self.wfile.flush()
            while True:
                try:
                    msg = client_queue.get(timeout=20)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": heartbeat\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with sse_lock:
                sse_clients.discard(client_queue)


def main() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), LaifaHandler)
    print("來發咖啡點餐伺服器已啟動：")
    print(f"  顧客點餐頁面：http://localhost:{PORT}/")
    print(f"  員工接單後台：http://localhost:{PORT}/staff  （預設密碼：{STAFF_PIN}）")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n伺服器已關閉")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
