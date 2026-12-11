"""
Aaiyra AI Assistant — Always-Available Windows System Tray & Quick Connect Agent
Built exclusively for Prince · Made by sudhanshu

Features:
  - Windows System Tray icon (minimize to tray, quick launch, status indicator)
  - Built-in Aaiyra Quick Connect QR window ("Connect Phone" -> scan with Android)
  - Global keyboard shortcut (Ctrl+Shift+A) to summon Aaiyra Dashboard anywhere
  - Desktop Shortcut creator & "Start with Windows" Registry auto-start toggle
  - Real-time PC automation, live screen share, OCR, webcam capture, & auto-reconnect

Requirements:
  pip install -r requirements.txt
"""

import argparse
import asyncio
import base64
import ctypes
import io
import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

import mss
import psutil
import pyautogui
import pygetwindow as gw
from PIL import Image, ImageDraw
import pystray
import qrcode
import websockets

try:
    import tkinter as tk
    from PIL import ImageTk
    HAS_TK = True
except ImportError:
    HAS_TK = False

try:
    import pytesseract
    HAS_TESSERACT = True
except ImportError:
    HAS_TESSERACT = False

try:
    import cv2
    HAS_CV2 = True
except ImportError:
    HAS_CV2 = False

CONFIG_PATH = Path.home() / ".aaiyra" / "windows_agent_config.json"

APP_CATALOG = {
    "chrome": ["chrome.exe", r"C:\Program Files\Google\Chrome\Application\chrome.exe"],
    "youtube": ["https://www.youtube.com"],
    "instagram": ["https://www.instagram.com"],
    "whatsapp": ["whatsapp:", r"shell:AppsFolder\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App"],
    "vscode": ["code", r"C:\Users\{user}\AppData\Local\Programs\Microsoft VS Code\Code.exe"],
    "vs code": ["code"],
    "terminal": ["wt.exe", "cmd.exe"],
    "windows terminal": ["wt.exe"],
    "explorer": ["explorer.exe"],
    "file explorer": ["explorer.exe"],
    "settings": ["ms-settings:"],
    "calculator": ["calc.exe"],
    "notepad": ["notepad.exe"],
}

pyautogui.FAILSAFE = True


def load_config() -> dict:
    if CONFIG_PATH.exists():
        return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    return {}


def save_config(cfg: dict) -> None:
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def http_json(url: str, body: dict | None = None, method: str = "POST") -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def pair_device(server_url: str, code: str) -> dict:
    base = server_url.rstrip("/")
    data = http_json(
        f"{base}/api/connect/pair/claim",
        {
            "code": code.strip(),
            "deviceName": f"{socket.gethostname()} (Windows)",
            "platform": "windows",
            "networkType": "Local Wi-Fi" if "localhost" in base or "192.168." in base else "Remote Bridge",
        },
    )
    cfg = {
        "serverUrl": base,
        "deviceId": data["deviceId"],
        "deviceToken": data["deviceToken"],
        "deviceName": data.get("deviceName", f"{socket.gethostname()} (Windows)"),
    }
    save_config(cfg)
    print(f"[Aaiyra] Paired successfully as {cfg['deviceName']} ({cfg['deviceId']})")
    return cfg


def toggle_windows_autostart(enable: bool) -> tuple[bool, str]:
    if platform.system() != "Windows":
        return False, "Auto-start is only supported on Windows."
    try:
        import winreg
        key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_ALL_ACCESS) as key:
            if enable:
                exe = sys.executable.replace("python.exe", "pythonw.exe")
                script = str(Path(__file__).resolve())
                winreg.SetValueEx(key, "AaiyraAIAgent", 0, winreg.REG_SZ, f'"{exe}" "{script}" --stream-screen')
                return True, "Aaiyra will start automatically with Windows."
            else:
                try:
                    winreg.DeleteValue(key, "AaiyraAIAgent")
                except FileNotFoundError:
                    pass
                return True, "Removed Aaiyra from Windows startup."
    except Exception as exc:
        return False, f"Startup toggle error: {exc}"


def is_autostart_enabled() -> bool:
    if platform.system() != "Windows":
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run") as key:
            winreg.QueryValueEx(key, "AaiyraAIAgent")
            return True
    except Exception:
        return False


def create_desktop_shortcut(server_url: str) -> str:
    desktop = Path.home() / "Desktop"
    desktop.mkdir(parents=True, exist_ok=True)
    shortcut = desktop / "Aaiyra AI.url"
    shortcut.write_text(f"[InternetShortcut]\nURL={server_url}\n", encoding="utf-8")
    return str(shortcut)


def create_tray_icon(color: str = "#22D3EE") -> Image.Image:
    img = Image.new("RGBA", (64, 64), (7, 9, 15, 255))
    draw = ImageDraw.Draw(img)
    draw.ellipse((6, 6, 58, 58), outline=color, width=4)
    draw.ellipse((18, 18, 46, 46), fill=color)
    return img


def capture_screen_data_url(max_width: int = 1280) -> tuple[str, str]:
    with mss.mss() as sct:
        monitor = sct.monitors[1]
        shot = sct.grab(monitor)
        img = Image.frombytes("RGB", shot.size, shot.rgb)

    ocr_text = ""
    if HAS_TESSERACT:
        try:
            ocr_text = pytesseract.image_to_string(img)[:2000].strip()
        except Exception:
            ocr_text = ""

    if img.width > max_width:
        ratio = max_width / float(img.width)
        img = img.resize((max_width, int(img.height * ratio)), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=68)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}", ocr_text


def capture_webcam_data_url() -> str | None:
    if not HAS_CV2:
        return None
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        return None
    try:
        ret, frame = cap.read()
        if not ret:
            return None
        ok, enc = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 75])
        if not ok:
            return None
        b64 = base64.b64encode(enc.tobytes()).decode("ascii")
        return f"data:image/jpeg;base64,{b64}"
    finally:
        cap.release()


def open_allowlisted_app(target: str, query_text: str = "") -> tuple[bool, str]:
    key = target.strip().lower()
    if key == "youtube" and query_text:
        url = f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(query_text)}"
        os.startfile(url)  # type: ignore[attr-defined]
        return True, f"Opened YouTube searching for '{query_text}'."

    if key == "chrome" and query_text:
        url = (
            query_text
            if query_text.startswith(("http://", "https://"))
            else f"https://www.google.com/search?q={urllib.parse.quote_plus(query_text)}"
        )
        os.startfile(url)  # type: ignore[attr-defined]
        return True, f"Opened browser for '{query_text}'."

    candidates = APP_CATALOG.get(key)
    if not candidates:
        return False, f"'{target}' is not in the authorized Windows app allowlist."

    user = os.getlogin()
    for item in candidates:
        resolved = item.replace("{user}", user)
        if resolved.startswith(("http://", "https://", "ms-settings:", "whatsapp:", "shell:")):
            os.startfile(resolved)  # type: ignore[attr-defined]
            return True, f"Launched {target}."
        exe = shutil.which(resolved) or (resolved if os.path.exists(resolved) else None)
        if exe:
            subprocess.Popen([exe], shell=False)
            return True, f"Launched {target}."
    return False, f"Could not locate executable for {target} on this PC."


def execute_desktop_command(action: str, payload: dict, ws_send_queue: asyncio.Queue) -> tuple[bool, str, str]:
    target = str(payload.get("target", "") or "")
    text = str(payload.get("text", "") or "")
    ocr_out = ""

    try:
        if action == "open_app":
            ok, msg = open_allowlisted_app(target, text)
            return ok, msg, ""

        if action == "switch_window":
            matches = gw.getWindowsWithTitle(target)
            if not matches:
                return False, f"No open window matching '{target}'.", ""
            win = matches[0]
            if win.isMinimized:
                win.restore()
            win.activate()
            return True, f"Switched focus to '{win.title}'.", ""

        if action == "minimize_window":
            win = gw.getWindowsWithTitle(target)[0] if target else gw.getActiveWindow()
            if win:
                win.minimize()
                return True, f"Minimized '{win.title}'.", ""
            return False, "No active window to minimize.", ""

        if action == "maximize_window":
            win = gw.getWindowsWithTitle(target)[0] if target else gw.getActiveWindow()
            if win:
                win.maximize()
                return True, f"Maximized '{win.title}'.", ""
            return False, "No active window to maximize.", ""

        if action == "close_app":
            matches = gw.getWindowsWithTitle(target)
            if not matches:
                return False, f"No open window matching '{target}'.", ""
            matches[0].close()
            return True, f"Requested close on '{matches[0].title}'.", ""

        if action == "type_text":
            if not text:
                return False, "No text provided to type.", ""
            pyautogui.write(text, interval=0.02)
            return True, f"Typed {len(text)} characters into active window.", ""

        if action == "scroll":
            amount = -400 if target.lower() == "down" else 400
            pyautogui.scroll(amount)
            return True, f"Scrolled {'down' if amount < 0 else 'up'}.", ""

        if action == "search_files":
            search_root = Path.home()
            hits = []
            for p in search_root.rglob(f"*{target}*"):
                hits.append(str(p))
                if len(hits) >= 10:
                    break
            return True, f"Found {len(hits)} file(s): " + ", ".join(hits[:5]), ""

        if action in ("take_screenshot", "read_screen_ocr"):
            data_url, ocr_out = capture_screen_data_url()
            ws_send_queue.put_nowait({
                "type": "pc:screen_frame",
                "dataUrl": data_url,
                "ocrText": ocr_out,
            })
            return True, "Captured Windows screen frame.", ocr_out

        if action == "capture_webcam":
            cam_url = capture_webcam_data_url()
            if not cam_url:
                return False, "Webcam unavailable or OpenCV not installed.", ""
            ws_send_queue.put_nowait({"type": "device:camera_frame", "dataUrl": cam_url})
            return True, "Captured webcam frame.", ""

        if action == "lock_pc":
            if platform.system() == "Windows":
                ctypes.windll.user32.LockWorkStation()  # type: ignore[attr-defined]
                return True, "Windows workstation locked.", ""
            return False, "Lock workstation is only supported on Windows.", ""

        if action == "system_status":
            batt = psutil.sensors_battery()
            return True, (
                f"CPU {psutil.cpu_percent()}%, RAM {psutil.virtual_memory().percent}%, "
                f"Battery {batt.percent if batt else 'AC'}%"
            ), ""

        return False, f"Unsupported desktop action: {action}", ""
    except Exception as exc:
        return False, f"Desktop action failed: {exc}", ""


class QuickConnectWindowManager:
    """Native Tkinter QR Pairing & Approval window on Windows PC."""

    def __init__(self, server_url: str):
        self.server_url = server_url.rstrip("/")
        self.status_label = None
        self.approval_frame = None
        self.root = None
        self.current_session_id = None

    def open_qr_window(self):
        if not HAS_TK:
            webbrowser.open(self.server_url)
            return

        def _run_tk():
            data = http_json(f"{self.server_url}/api/connect/pair/create", {"initiator": "windows"})
            self.current_session_id = data["pairingSessionId"]

            qr_img = qrcode.make(data["qrPayload"]).resize((240, 240))
            root = tk.Tk()
            self.root = root
            root.title("Aaiyra Quick Connect — Pair Phone")
            root.configure(bg="#07090F")
            root.geometry("380x470")

            tk.Label(
                root,
                text="AAIYRA QUICK CONNECT",
                fg="#22D3EE",
                bg="#07090F",
                font=("Segoe UI", 13, "bold"),
            ).pack(pady=(18, 4))

            tk.Label(
                root,
                text="Scan this QR code with Aaiyra on your Android phone",
                fg="#94A3B8",
                bg="#07090F",
                font=("Segoe UI", 9),
            ).pack(pady=(0, 14))

            photo = ImageTk.PhotoImage(qr_img)
            img_label = tk.Label(root, image=photo, bg="#07090F")
            img_label.image = photo  # type: ignore[attr-defined]
            img_label.pack()

            tk.Label(
                root,
                text=f"Code: {data['code']}",
                fg="#EEF2F9",
                bg="#07090F",
                font=("Consolas", 13, "bold"),
            ).pack(pady=(10, 4))

            self.status_label = tk.Label(
                root,
                text="Waiting for your phone to connect...",
                fg="#22D3EE",
                bg="#07090F",
                wraplength=330,
                font=("Segoe UI", 10),
            )
            self.status_label.pack(pady=8)

            self.approval_frame = tk.Frame(root, bg="#07090F")
            self.approval_frame.pack(pady=6)

            root.mainloop()
            self.root = None

        threading.Thread(target=_run_tk, daemon=True).start()

    def handle_pairing_event(self, msg: dict):
        if not self.root or not self.status_label:
            return
        mtype = msg.get("type")
        if mtype == "pairing:approval_required" and msg.get("pairingSessionId") == self.current_session_id:
            dev_name = msg.get("deviceName", "Android Phone")
            sid = msg["pairingSessionId"]

            def _update():
                self.status_label.config(text=f"{dev_name} wants to connect. Approve?", fg="#FBBF24")
                for w in self.approval_frame.winfo_children():
                    w.destroy()
                tk.Button(
                    self.approval_frame,
                    text="Approve Device",
                    bg="#34D399",
                    fg="#07090F",
                    command=lambda: threading.Thread(
                        target=lambda: http_json(f"{self.server_url}/api/connect/pair/approve/{sid}", {"approved": True}),
                        daemon=True,
                    ).start(),
                ).pack(side=tk.LEFT, padx=6)
                tk.Button(
                    self.approval_frame,
                    text="Reject",
                    bg="#334155",
                    fg="#EEF2F9",
                    command=lambda: threading.Thread(
                        target=lambda: http_json(f"{self.server_url}/api/connect/pair/approve/{sid}", {"approved": False}),
                        daemon=True,
                    ).start(),
                ).pack(side=tk.LEFT, padx=6)

            self.root.after(0, _update)

        elif mtype == "pairing:resolved" and msg.get("pairingSessionId") == self.current_session_id:
            status = msg.get("status")

            def _done():
                for w in self.approval_frame.winfo_children():
                    w.destroy()
                if status == "approved":
                    self.status_label.config(
                        text="Your Android device has been connected successfully.",
                        fg="#34D399",
                    )
                else:
                    self.status_label.config(text="Pairing request was declined.", fg="#FB7185")

            self.root.after(0, _done)


def start_global_hotkey_listener(server_url: str):
    """Registers Ctrl+Shift+A globally on Windows to open Aaiyra instantly."""
    if platform.system() != "Windows":
        return

    def _hotkey_loop():
        user32 = ctypes.windll.user32
        MOD_CONTROL = 0x0002
        MOD_SHIFT = 0x0004
        VK_A = 0x41
        if not user32.RegisterHotKey(None, 1, MOD_CONTROL | MOD_SHIFT, VK_A):
            return
        try:
            msg = ctypes.wintypes.MSG()  # type: ignore[attr-defined]
            while user32.GetMessageA(ctypes.byref(msg), None, 0, 0) != 0:
                if msg.message == 0x0312:  # WM_HOTKEY
                    webbrowser.open(server_url)
                user32.TranslateMessage(ctypes.byref(msg))
                user32.DispatchMessageA(ctypes.byref(msg))
        finally:
            user32.UnregisterHotKey(None, 1)

    threading.Thread(target=_hotkey_loop, daemon=True).start()


async def run_agent(
    cfg: dict,
    stream_screen: bool,
    qr_mgr: QuickConnectWindowManager,
    tray_icon: pystray.Icon,
    send_queue_holder: list,
) -> None:
    server_url = cfg["serverUrl"].rstrip("/")
    ws_scheme = "wss" if server_url.startswith("https://") else "ws"
    host_part = server_url.split("://", 1)[1]
    ws_url = (
        f"{ws_scheme}://{host_part}/ws/connect"
        f"?role=windows&deviceId={urllib.parse.quote(cfg['deviceId'])}"
        f"&token={urllib.parse.quote(cfg['deviceToken'])}"
    )

    send_queue: asyncio.Queue = asyncio.Queue()
    send_queue_holder.clear()
    send_queue_holder.append(send_queue)

    backoff = 2
    while True:
        try:
            tray_icon.icon = create_tray_icon("#FBBF24")
            tray_icon.title = "Aaiyra AI — Reconnecting..."
            async with websockets.connect(ws_url, ping_interval=20, ping_timeout=20) as ws:
                backoff = 2
                tray_icon.icon = create_tray_icon("#34D399")
                tray_icon.title = "Aaiyra AI — Connected (Ctrl+Shift+A)"

                async def sender_loop():
                    while True:
                        msg = await send_queue.get()
                        await ws.send(json.dumps(msg))

                async def telemetry_loop():
                    while True:
                        batt = psutil.sensors_battery()
                        active_win = gw.getActiveWindow()
                        await send_queue.put({
                            "type": "telemetry",
                            "batteryPercent": int(batt.percent) if batt else None,
                            "isCharging": bool(batt.power_plugged) if batt else None,
                            "cpuPercent": round(psutil.cpu_percent(interval=None), 1),
                            "ramPercent": round(psutil.virtual_memory().percent, 1),
                            "activeWindow": active_win.title if active_win else "Desktop",
                            "localTime": time.strftime("%I:%M %p · %d %b %Y"),
                            "networkType": "Local Wi-Fi" if "localhost" in server_url or "192.168." in server_url else "Remote Bridge",
                        })
                        if stream_screen:
                            data_url, ocr_txt = capture_screen_data_url(max_width=1024)
                            await send_queue.put({
                                "type": "pc:screen_frame",
                                "dataUrl": data_url,
                                "ocrText": ocr_txt,
                            })
                        await asyncio.sleep(3)

                async def receiver_loop():
                    async for raw in ws:
                        msg = json.loads(raw)
                        mtype = msg.get("type")
                        if mtype in ("security:emergency_disconnect", "security:disconnect"):
                            tray_icon.stop()
                            sys.exit(0)
                        elif mtype in ("pairing:approval_required", "pairing:resolved"):
                            qr_mgr.handle_pairing_event(msg)
                        elif mtype == "command:execute":
                            action = str(msg.get("action", ""))
                            payload = msg.get("payload") or {}
                            ok, message, ocr_text = execute_desktop_command(action, payload, send_queue)
                            await send_queue.put({
                                "type": "command:result",
                                "action": action,
                                "ok": ok,
                                "message": message,
                                "ocrText": ocr_text,
                            })

                await asyncio.gather(sender_loop(), telemetry_loop(), receiver_loop())
        except Exception as exc:
            tray_icon.icon = create_tray_icon("#64748B")
            tray_icon.title = f"Aaiyra AI — Reconnecting in {backoff}s"
            print(f"[Aaiyra] Connection error: {exc}. Reconnecting in {backoff}s...")
            await asyncio.sleep(backoff)
            backoff = min(20, backoff * 2)


def main():
    parser = argparse.ArgumentParser(description="Aaiyra Always-Available Windows Tray Agent")
    parser.add_argument("--server", help="Aaiyra Server URL")
    parser.add_argument("--pair", help="6-digit pairing code from Aaiyra Connect")
    parser.add_argument("--stream-screen", action="store_true", help="Stream authorized desktop preview")
    args = parser.parse_args()

    cfg = load_config()
    if args.pair:
        if not args.server and not cfg.get("serverUrl"):
            print("Error: --server URL is required when pairing for the first time.")
            sys.exit(1)
        cfg = pair_device(args.server or cfg["serverUrl"], args.pair)
    elif not cfg.get("deviceToken"):
        print("Not paired yet. Run with --server <URL> --pair <6_DIGIT_CODE>")
        sys.exit(1)

    server_url = cfg["serverUrl"]
    qr_mgr = QuickConnectWindowManager(server_url)
    send_queue_holder: list = []

    def relay_phone(action: str):
        if send_queue_holder:
            send_queue_holder[0].put_nowait({
                "type": "command:relay",
                "targetPlatform": "android",
                "action": action,
                "payload": {},
            })

    menu = pystray.Menu(
        pystray.MenuItem("Open Aaiyra AI (Ctrl+Shift+A)", lambda _i, _m: webbrowser.open(server_url)),
        pystray.MenuItem("Connect Phone (Show QR)", lambda _i, _m: qr_mgr.open_qr_window()),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Find Connected Phone", lambda _i, _m: relay_phone("find_phone")),
        pystray.MenuItem("Request Phone Location", lambda _i, _m: relay_phone("request_location")),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Create Desktop Shortcut", lambda _i, _m: create_desktop_shortcut(server_url)),
        pystray.MenuItem(
            "Start with Windows",
            lambda _i, _m: toggle_windows_autostart(not is_autostart_enabled()),
            checked=lambda _m: is_autostart_enabled(),
        ),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Exit Aaiyra Tray", lambda icon, _m: (icon.stop(), os._exit(0))),
    )

    tray_icon = pystray.Icon("AaiyraAI", create_tray_icon("#FBBF24"), "Aaiyra AI — Starting...", menu)
    start_global_hotkey_listener(server_url)

    threading.Thread(
        target=lambda: asyncio.run(run_agent(cfg, args.stream_screen, qr_mgr, tray_icon, send_queue_holder)),
        daemon=True,
    ).start()

    tray_icon.run()


if __name__ == "__main__":
    main()
