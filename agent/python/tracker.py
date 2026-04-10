import time
import json
import threading
import requests
import platform
import os
import sys
import getpass
from datetime import datetime
from pynput import keyboard
from browser_history.browsers import Chrome, Edge, Firefox
import mss
import pygetwindow as gw

# Configuration
API_URL = "http://localhost:8000/api"
SESSION_FILE = "agent_session.json"

class Tracker:
    def __init__(self, email=None, password=None):
        self.session = requests.Session()
        self.running = False
        self.key_buffer = []
        self.last_history_timestamp = datetime.now()
        self.email = email
        self.password = password
        self.screenshot_interval = 300
        self.allow_screenshots = True
        
    def load_session(self):
        if os.path.exists(SESSION_FILE):
            try:
                with open(SESSION_FILE, 'r') as f:
                    cookies = json.load(f)
                    self.session.cookies.update(cookies)
                # Verify session
                res = self.session.get(f"{API_URL}/auth/me/")
                if res.status_code == 200:
                    print("Session restored.")
                    return True
                else:
                    print("Session expired.")
            except:
                pass
        return False

    def save_session(self):
        with open(SESSION_FILE, 'w') as f:
            json.dump(self.session.cookies.get_dict(), f)

    def login(self):
        if self.load_session():
            return True

        # If no credentials provided, prompt
        if not self.email:
            print("Please enter credentials manually:")
            self.email = input("Email: ").strip()
        if not self.password:
            self.password = getpass.getpass("Password: ").strip()

        try:
            url = f"{API_URL}/auth/"
            print(f"Logging in as {self.email}...")
            response = self.session.post(
                url,
                json={"email": self.email, "password": self.password}
            )
            if response.status_code == 200:
                print("Login successful.")
                self.save_session()
                return True
            else:
                print(f"Login failed: {response.text}")
                return False
        except Exception as e:
            print(f"Login error: {e}")
            return False

    def fetch_settings(self):
        try:
            res = self.session.get(f"{API_URL}/app/settings/")
            if res.status_code == 200:
                data = res.json()
                self.screenshot_interval = int(data.get("screenshotIntervalSeconds", 300))
                self.allow_screenshots = data.get("allowEmployeeScreenshots", True)
                # print(f"Settings updated: Interval={self.screenshot_interval}s")
            else:
                print(f"Failed to fetch settings: {res.status_code}")
        except Exception as e:
            print(f"Error fetching settings: {e}")

    def send_keystrokes(self):
        while self.running:
            time.sleep(10)
            if self.key_buffer:
                keys = list(self.key_buffer)
                self.key_buffer.clear()
                
                try:
                    window = gw.getActiveWindow()
                    title = window.title if window else "Unknown"
                except:
                    title = "Unknown"
                
                payload = {
                    "window_title": title,
                    "key_count": len(keys),
                    "content": "".join(keys),
                    "captured_at": datetime.now().astimezone().isoformat()
                }
                
                try:
                    res = self.session.post(f"{API_URL}/keystrokes/", json=payload)
                    if res.status_code != 201:
                        print(f"Failed to send keystrokes: {res.status_code}")
                except Exception as e:
                    print(f"Error sending keystrokes: {e}")

    def on_press(self, key):
        try:
            char = key.char
            if char:
                self.key_buffer.append(char)
        except AttributeError:
            if key == keyboard.Key.space:
                self.key_buffer.append(" ")
            elif key == keyboard.Key.enter:
                self.key_buffer.append("\n")

    def start_keylogger(self):
        listener = keyboard.Listener(on_press=self.on_press)
        listener.start()
        threading.Thread(target=self.send_keystrokes, daemon=True).start()

    def check_web_history(self):
        while self.running:
            time.sleep(60)
            try:
                histories = []
                for Browser in [Chrome, Edge, Firefox]:
                    try:
                        b = Browser()
                        outputs = b.fetch_history()
                        histories.extend(outputs.histories)
                    except:
                        pass
                
                new_visits = [
                    (dt, url) for dt, url in histories 
                    if dt.replace(tzinfo=None) > self.last_history_timestamp
                ]
                
                if new_visits:
                    self.last_history_timestamp = datetime.now()
                    for dt, url in new_visits:
                        payload = {
                            "url": url,
                            "title": "",
                            "visit_time": dt.isoformat()
                        }
                        try:
                            self.session.post(f"{API_URL}/web-visits/", json=payload)
                        except:
                            pass
            except Exception as e:
                print(f"History error: {e}")

    def capture_screenshot(self):
        with mss.mss() as sct:
            while self.running:
                # Update settings before capture
                self.fetch_settings()
                
                if not self.allow_screenshots:
                    time.sleep(60)
                    continue

                try:
                    filename = f"monitor-{int(time.time())}.png"
                    sct.shot(output=filename)
                    
                    # 1. Get Presigned URL
                    presign_payload = {
                        "is_idle": False,
                        "app_name": "Unknown",
                        "window_title": "Unknown"
                    }
                    res = self.session.post(f"{API_URL}/screenshots/presign_upload/", json=presign_payload)
                    
                    if res.status_code == 200:
                        data = res.json()
                        upload_url = data["upload_url"]
                        
                        # 2. Upload to MinIO
                        with open(filename, 'rb') as f:
                            put_res = requests.put(upload_url, data=f)
                            
                        if put_res.status_code in [200, 204]:
                            print(f"Screenshot uploaded. Next in {self.screenshot_interval}s.")
                        else:
                            print(f"Upload failed: {put_res.status_code}")
                    else:
                        print(f"Failed to get presigned URL: {res.status_code}")

                    if os.path.exists(filename):
                        os.remove(filename)
                        
                except Exception as e:
                    print(f"Screenshot error: {e}")
                
                time.sleep(self.screenshot_interval)

    def start(self):
        if not self.login():
            return
        
        self.running = True
        print(f"Agent running. Interval: {self.screenshot_interval}s")
        
        self.start_keylogger()
        threading.Thread(target=self.check_web_history, daemon=True).start()
        threading.Thread(target=self.capture_screenshot, daemon=True).start()
        
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            self.running = False
            print("Stopping...")

if __name__ == "__main__":
    email = sys.argv[1] if len(sys.argv) > 1 else None
    password = sys.argv[2] if len(sys.argv) > 2 else None
    tracker = Tracker(email, password)
    tracker.start()
