#!/usr/bin/env python3
import asyncio
import json
import time
import signal
import sys
import os
from macimu import IMU

try:
    import websockets
    from websockets.asyncio.server import serve
except ImportError:
    print("\033[91m[!] pip install websockets\033[0m")
    sys.exit(1)

class SensorMonitor:
    def __init__(self):
        self.imu = IMU(accel=True, gyro=True, als=True, lid=True)
        self.latest_data = {
            "accel": {"x": 0, "y": 0, "z": 0},
            "gyro": {"x": 0, "y": 0, "z": 0},
            "als": {"lux": 0, "channels": [0,0,0,0]},
            "lid": 0,
            "timestamp": 0
        }
        self.clients = set()

    def start_imu(self):
        try:
            self.imu.start()
            print("\033[92m[✓] IMU started with all sensors\033[0m")
        except PermissionError:
            print("\033[91m[!] Error: macimu requires root. Run with sudo.\033[0m")
            sys.exit(1)

    def stop_imu(self):
        self.imu.stop()
        print("\033[92m[✓] IMU stopped\033[0m")

    async def sensor_loop(self):
        while True:
            # Read Accel
            accel_samples = self.imu.read_accel()
            if accel_samples:
                s = accel_samples[-1]
                self.latest_data["accel"] = {"x": s.x, "y": s.y, "z": s.z}

            # Read Gyro
            gyro_samples = self.imu.read_gyro()
            if gyro_samples:
                s = gyro_samples[-1]
                self.latest_data["gyro"] = {"x": s.x, "y": s.y, "z": s.z}

            # Read ALS
            als = self.imu.read_als()
            if als:
                self.latest_data["als"] = {"lux": als.lux, "channels": als.channels}

            # Read Lid
            lid = self.imu.read_lid()
            if lid is not None:
                self.latest_data["lid"] = lid

            self.latest_data["timestamp"] = time.time()
            await asyncio.sleep(0.033)  # ~30Hz polling

    async def broadcast_loop(self):
        while True:
            if self.clients:
                msg = json.dumps(self.latest_data)
                dead_clients = set()
                for ws in self.clients:
                    try:
                        await ws.send(msg)
                    except Exception:
                        dead_clients.add(ws)
                self.clients -= dead_clients
            await asyncio.sleep(0.033)  # ~30Hz broadcast

    async def ws_handler(self, websocket):
        self.clients.add(websocket)
        print(f"\033[94m[+] Client connected ({len(self.clients)} total)\033[0m")
        try:
            async for _ in websocket:
                pass
        finally:
            self.clients.discard(websocket)
            print(f"\033[90m[-] Client disconnected ({len(self.clients)} remaining)\033[0m")

monitor = SensorMonitor()

async def main():
    if os.geteuid() != 0:
        print(f"\033[91m\033[1m[!] Run with: sudo python3 {sys.argv[0]}\033[0m")
        sys.exit(1)

    monitor.start_imu()
    
    stop = asyncio.Event()
    loop = asyncio.get_event_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop.set)

    async with serve(monitor.ws_handler, "localhost", 8888):
        print("\033[96m[→] Sensor Monitor WebSocket server on ws://localhost:8888\033[0m")
        
        sensor_task = asyncio.create_task(monitor.sensor_loop())
        broadcast_task = asyncio.create_task(monitor.broadcast_loop())

        await stop.wait()
        print("\n\033[93m[!] Shutting down...\033[0m")
        
        sensor_task.cancel()
        broadcast_task.cancel()
        monitor.stop_imu()

if __name__ == "__main__":
    asyncio.run(main())
