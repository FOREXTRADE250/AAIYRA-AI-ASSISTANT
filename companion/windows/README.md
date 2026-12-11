# Aaiyra Always-Available Windows Tray App

Built exclusively for **Prince** · Made by **sudhanshu**

## Features
- **Windows System Tray**: Minimizes cleanly to the system tray with Green/Yellow/Grey connection status.
- **Aaiyra Quick Connect QR**: Right-click tray -> **Connect Phone (Show QR)** displays a single-use QR code right on your PC screen and lets you approve your Android phone.
- **Global Shortcut (`Ctrl+Shift+A`)**: Launch or focus Aaiyra from anywhere on Windows.
- **Start with Windows & Desktop Shortcut**: Toggle Windows auto-start and create a Desktop shortcut right from the tray menu.

## Setup
```powershell
pip install -r requirements.txt
python aaiyra_windows_agent.py --server YOUR_APP_URL --pair 123456 --stream-screen
```
After first pairing, simply run:
```powershell
python aaiyra_windows_agent.py --stream-screen
```
