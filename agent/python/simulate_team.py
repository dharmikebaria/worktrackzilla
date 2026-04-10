import time
import requests
import random
from datetime import datetime
import threading
import sys

# Configuration
API_URL = "http://localhost:8000/api"
DEMO_USERS = [
    {"email": "iris@tenant.com", "password": "Passw0rd!"},
    {"email": "sophie@tenant.com", "password": "Passw0rd!"},
    {"email": "shawn@tenant.com", "password": "Passw0rd!"},
    {"email": "ashley@tenant.com", "password": "Passw0rd!"},
    {"email": "mika@tenant.com", "password": "Passw0rd!"}
]

class UserSimulator:
    def __init__(self, user):
        self.email = user["email"]
        self.password = user["password"]
        self.session = requests.Session()
        self.running = True
        self.interval = random.randint(15, 45) # Random interval for realistic feel
        
    def login(self):
        try:
            res = self.session.post(f"{API_URL}/auth/", json={
                "email": self.email, "password": self.password
            })
            if res.status_code == 200:
                print(f"[{self.email}] Logged in.")
                return True
            else:
                print(f"[{self.email}] Login failed: {res.status_code}")
                return False
        except Exception as e:
            print(f"[{self.email}] Connection error: {e}")
            return False

    def simulate_activity(self):
        if not self.login():
            return

        while self.running:
            # 1. Random Keystrokes
            if random.random() > 0.3:
                payload = {
                    "window_title": random.choice(["Visual Studio Code", "Chrome", "Slack", "Teams"]),
                    "key_count": random.randint(10, 200),
                    "content": "Simulated typing content...",
                    "captured_at": datetime.now().astimezone().isoformat()
                }
                self.session.post(f"{API_URL}/keystrokes/", json=payload)
                print(f"[{self.email}] Sent keystrokes.")

            # 2. Random Web Visit
            if random.random() > 0.7:
                payload = {
                    "url": random.choice(["https://github.com", "https://stackoverflow.com", "https://jira.com"]),
                    "title": "Work related site",
                    "visit_time": datetime.now().astimezone().isoformat()
                }
                self.session.post(f"{API_URL}/web-visits/", json=payload)
                print(f"[{self.email}] Sent web visit.")

            # 3. Heartbeat / Screenshot (Mock)
            # We won't upload real images to save bandwidth/disk, but we could presign
            # Just verify auth works mainly.
            
            time.sleep(self.interval)

def start_simulation():
    print("Starting Team Simulation...")
    threads = []
    for user in DEMO_USERS:
        sim = UserSimulator(user)
        t = threading.Thread(target=sim.simulate_activity, daemon=True)
        t.start()
        threads.append(t)
        time.sleep(1) # Stagger starts

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping simulation...")

if __name__ == "__main__":
    start_simulation()
