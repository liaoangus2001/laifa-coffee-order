#!/usr/bin/env python3
"""
來發咖啡點餐系統後端伺服器（純 Python 標準函式庫，免安裝額外套件）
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
import time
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

# 伺服器端權威價目表（防止前端竄改金額）
MENU_CATALOG = {
    "classic-black": {"name": "一般黑咖啡（美式）", "price": 80, "isDrink": True},
    "specialty-black": {"name": "精品黑咖啡", "price": 100, "isDrink": True},
    "espresso-40": {"name": "ESPRESSO（40cc）", "price": 80, "isDrink": True},
    "pingtung-lemon": {"name": "屏東檸檬咖啡（西西里）", "price": 120, "isDrink": True},
    "dirty-coffee": {"name": "冰髒咖啡 Dirty", "price": 110, "isDrink": True},
    "classic-latte": {"name": "一般拿鐵", "price": 100, "isDrink": True},
    "flat-white": {"name": "Flat White 澳白", "price": 100, "isDrink": True},
    "specialty-latte": {"name": "精品拿鐵", "price": 130, "isDrink": True},
    "brown-sugar-latte": {"name": "台灣黑糖拿鐵咖啡", "price": 120, "isDrink": True},
    "rose-salt-latte": {"name": "異國玫瑰海鹽拿鐵咖啡", "price": 120, "isDrink": True},
    "uji-matcha-coffee-latte": {"name": "日本宇治抹茶拿鐵咖啡", "price": 130, "isDrink": True},
    "valrhona-mocha": {"name": "法芙娜可可拿鐵咖啡", "price": 150, "isDrink": True},
    "oatside-latte": {"name": "Oatside 燕麥奶拿鐵", "price": 120, "isDrink": True},
    "drip-yirgacheffe": {"name": "衣索比亞 耶加雪菲", "price": 120, "isDrink": True},
    "drip-costa-rica": {"name": "哥斯大黎加 音樂家系列", "price": 130, "isDrink": True},
    "drip-guatemala": {"name": "瓜地馬拉 薇薇特南果", "price": 110, "isDrink": True},
    "uva-milk-tea": {"name": "斯里蘭卡烏瓦鮮奶茶", "price": 100, "isDrink": True},
    "honey-sencha-milk-tea": {"name": "日本蜂蜜煎茶鮮奶茶", "price": 110, "isDrink": True},
    "chamomile-milk-tea": {"name": "洋甘菊煎奶茶", "price": 110, "isDrink": True},
    "uji-matcha-aulait": {"name": "日本宇治抹茶歐蕾", "price": 110, "isDrink": True},
}

ADDON_PRICES = {
    "oat-milk": 20,
    "extra-shot": 20,
}

# 禁止透過靜態檔案直接下載的檔案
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


def get_dessert_board() -> dict:
    with db_lock:
        conn = get_db()
        row = conn.execute(
            "SELECT value_json, updated_at FROM settings WHERE key = 'dessert_board'"
        ).fetchone()
        conn.close()
    if not row:
        return {"items": [], "note": "", "updatedAt": ""}
    data = json.loads(row["value_json"])
    data["updatedAt"] = row["updated_at"]
    return data


def save_dessert_board(payload: dict) -> dict:
    raw_items = payload.get("items") or []
    if not isinstance(raw_items, list):
        raise ValueError("白板甜點列表格式錯誤")
    clean_items = []
    for idx, it in enumerate(raw_items[:30]):
        name = str(it.get("name") or "").strip()[:40]
        if not name:
            continue
        price = max(0, min(9999, int(it.get("price") or 0)))
        item_id = str(it.get("id") or f"wb-{idx + 1}").strip()[:40]
        clean_items.append(
            {
                "id": item_id,
                "name": name,
                "price": price,
                "tag": str(it.get("tag") or "").strip()[:12],
                "description": str(it.get("description") or "").strip()[:120],
                "canHeat": bool(it.get("canHeat")),
                "soldOut": bool(it.get("soldOut")),
            }
        )
    board_note = str(payload.get("note") or "").strip()[:120]
    now_str = datetime.now().strftime("%Y/%m/%d %H:%M")
    board_data = {"items": clean_items, "note": board_note, "updatedAt": now_str}
    with db_lock:
        conn = get_db()
        conn.execute(
            """
            INSERT INTO settings (key, value_json, updated_at)
            VALUES ('dessert_board', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
            """,
            (json.dumps({"items": clean_items, "note": board_note}, ensure_ascii=False), now_str),
        )
        conn.commit()
        conn.close()
    broadcast_event("board_updated", board_data)
    return board_data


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


def next_order_no(conn: sqlite3.Connection, business_date: str) -> str:
    row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM orders WHERE business_date = ?",
        (business_date,),
    ).fetchone()
    seq = (row["cnt"] if row else 0) + 1
    while True:
        candidate = f"LF-{seq:03d}"
        exists = conn.execute(
            "SELECT 1 FROM orders WHERE order_no = ?", (candidate,)
        ).fetchone()
        if not exists:
            return candidate
        seq += 1


def create_order(payload: dict) -> dict:
    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ValueError("點餐單至少需包含一個品項")

    dining_mode = "takeout" if payload.get("diningMode") == "takeout" else "dine-in"
    table_no = str(payload.get("tableNo") or "A1").strip()[:20]
    customer_name = str(payload.get("customerName") or "").strip()[:20]
    # 會員身分僅能由員工端認定，顧客送單時一律為 False
    is_member = False
    order_note = str(payload.get("note") or "").strip()[:80]

    board = get_dessert_board()
    board_map = {it["id"]: it for it in board.get("items", [])}

    if dining_mode == "dine-in":
        dining_label = f"內用（桌號 {table_no}）"
    else:
        dining_label = f"外帶（{customer_name}）" if customer_name else "外帶"

    normalized_items = []
    subtotal = 0
    takeout_discount = 0
    member_discount = 0
    total_qty = 0

    for entry in raw_items:
        item_id = str(entry.get("itemId") or "")
        catalog_item = MENU_CATALOG.get(item_id)
        if not catalog_item:
            board_dessert = board_map.get(item_id)
            if not board_dessert:
                raise ValueError(f"品項未在今日供應名單中：{item_id}")
            if board_dessert.get("soldOut"):
                raise ValueError(f"「{board_dessert['name']}」今日已售完")
            catalog_item = {
                "name": board_dessert["name"],
                "price": int(board_dessert["price"]),
                "isDrink": False,
            }

        qty = int(entry.get("qty") or 0)
        if qty < 1 or qty > 30:
            raise ValueError("單品數量須介於 1 至 30 之間")

        addons = entry.get("addons") or []
        if not isinstance(addons, list):
            addons = []
        valid_addons = [a for a in addons if a in ADDON_PRICES]
        addons_sum = sum(ADDON_PRICES[a] for a in valid_addons)

        unit_base = catalog_item["price"] + addons_sum
        line_total = unit_base * qty

        subtotal += line_total
        total_qty += qty
        if catalog_item["isDrink"] and dining_mode == "takeout":
            takeout_discount += TAKEOUT_DRINK_DISCOUNT * qty
        if is_member:
            member_discount += MEMBER_ITEM_DISCOUNT * qty

        normalized_items.append(
            {
                "itemId": item_id,
                "name": catalog_item["name"],
                "spec": str(entry.get("spec") or "").strip()[:80],
                "note": str(entry.get("note") or "").strip()[:60],
                "qty": qty,
                "unitPrice": unit_base,
                "lineTotal": line_total,
            }
        )

    total = max(0, subtotal - takeout_discount - member_discount)
    now = datetime.now()
    created_at = now.strftime("%Y/%m/%d %H:%M:%S")
    business_date = now.strftime("%Y-%m-%d")
    receipt_token = secrets.token_urlsafe(16)

    with db_lock:
        conn = get_db()
        order_no = next_order_no(conn, business_date)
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
                1 if is_member else 0,
                order_note,
                json.dumps(normalized_items, ensure_ascii=False),
                subtotal,
                takeout_discount,
                member_discount,
                total,
                total_qty,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM orders WHERE order_no = ?", (order_no,)
        ).fetchone()
        conn.close()

    staff_order = row_to_order(row, include_token=False)
    customer_order = row_to_order(row, include_token=True)
    broadcast_event("new_order", staff_order)
    return customer_order


class LaifaHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:
        # 保留精簡日誌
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
        if length <= 0 or length > 200_000:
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
        clean = rel_path.lstrip("/")
        if not clean:
            clean = "index.html"
        target = (BASE_DIR / clean).resolve()

        # 防止路徑穿越及存取後端程式碼／資料庫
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

        # 顧客端首頁（僅點餐介面）
        if path in ("/", "/index.html"):
            self.serve_static_file("index.html")
            return

        # 員工端獨立入口
        if path in ("/staff", "/staff/", "/staff.html"):
            self.serve_static_file("staff.html")
            return

        # 今日甜點小白板（顧客與員工皆可讀取）
        if path == "/api/board":
            self.send_json(HTTPStatus.OK, get_dessert_board())
            return

        # 顧客查詢自己單筆訂單狀態（需附帶下單時回傳的 receiptToken）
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

        # 員工端取得所有訂單列表
        if path == "/api/staff/orders":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            scope = (query.get("scope") or ["today"])[0]
            today = datetime.now().strftime("%Y-%m-%d")
            with db_lock:
                conn = get_db()
                if scope == "all":
                    rows = conn.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 200").fetchall()
                else:
                    rows = conn.execute(
                        "SELECT * FROM orders WHERE business_date = ? ORDER BY id DESC",
                        (today,),
                    ).fetchall()
                conn.close()
            self.send_json(HTTPStatus.OK, {"orders": [row_to_order(r) for r in rows]})
            return

        # 員工端即時推播 SSE 連線
        if path == "/api/staff/events":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "未授權的連線"})
                return
            self.handle_sse()
            return

        # 其他靜態資源（styles.css, app.js, menu-data.js, staff.css, staff.js）
        self.serve_static_file(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        # 顧客送出新訂單
        if path == "/api/orders":
            try:
                payload = self.read_json_body()
                order = create_order(payload)
            except (ValueError, json.JSONDecodeError) as exc:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            except Exception as exc:
                self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"建立訂單失敗：{exc}"})
                return
            self.send_json(HTTPStatus.CREATED, order)
            return

        # 員工登入驗證（PIN）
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

        # 員工登出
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

        if path == "/api/staff/board":
            if not self.is_staff_authorized(query):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "請先輸入員工密碼登入"})
                return
            try:
                payload = self.read_json_body()
                saved = save_dessert_board(payload)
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

            has_status = "status" in payload
            has_member = "isMember" in payload
            if not has_status and not has_member:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "未指定要更新的欄位"})
                return

            if has_status and str(payload.get("status") or "").strip() not in VALID_STATUSES:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "無效的訂單狀態"})
                return

            now_str = datetime.now().strftime("%Y/%m/%d %H:%M:%S")
            with db_lock:
                conn = get_db()
                row = conn.execute(
                    "SELECT * FROM orders WHERE order_no = ?", (order_no,)
                ).fetchone()
                if not row:
                    conn.close()
                    self.send_json(HTTPStatus.NOT_FOUND, {"error": "找不到該筆訂單"})
                    return

                new_status = str(payload.get("status")).strip() if has_status else row["status"]
                new_is_member = bool(payload.get("isMember")) if has_member else bool(row["is_member"])
                new_member_discount = (row["total_qty"] * MEMBER_ITEM_DISCOUNT) if new_is_member else 0
                new_total = max(0, row["subtotal"] - row["takeout_discount"] - new_member_discount)

                conn.execute(
                    """
                    UPDATE orders
                    SET status = ?, is_member = ?, member_discount = ?, total = ?, updated_at = ?
                    WHERE order_no = ?
                    """,
                    (new_status, 1 if new_is_member else 0, new_member_discount, new_total, now_str, order_no),
                )
                conn.commit()
                updated_row = conn.execute(
                    "SELECT * FROM orders WHERE order_no = ?", (order_no,)
                ).fetchone()
                conn.close()

            updated = row_to_order(updated_row)
            broadcast_event("order_updated", updated)
            self.send_json(HTTPStatus.OK, updated)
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
            # 立即送出連線確認
            self.wfile.write(b"event: connected\ndata: {\"ok\":true}\n\n")
            self.wfile.flush()

            while True:
                try:
                    msg = client_queue.get(timeout=20)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    # 每 20 秒送出心跳保持連線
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
    print(f"來發咖啡點餐伺服器已啟動：")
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
