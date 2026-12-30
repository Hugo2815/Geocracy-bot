"""Client à appeler depuis le bot. Variables : CONTROL_URL, BRIDGE_TOKEN.
Appels bloquants : dans discord.py, utiliser `await asyncio.to_thread(send_event, ...)`."""
import json, os, urllib.request

def call(method, path, payload=None):
    req = urllib.request.Request(os.environ["CONTROL_URL"].rstrip("/") + "/api/bridge/" + path,
        data=None if payload is None else json.dumps(payload).encode(), method=method,
        headers={"X-Bridge-Token": os.environ["BRIDGE_TOKEN"], "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)

def send_event(source, level, message):
    return call("POST", "events", {"source": source, "level": level, "message": message})

def send_agent(name, state, detail=""):
    return call("PUT", "agents", {"name": name, "state": state, "detail": detail})
