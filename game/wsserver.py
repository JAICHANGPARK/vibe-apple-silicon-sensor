import asyncio
import websockets
import json
from macimu import IMU
import signal
import sys

# Global flag for graceful shutdown
running = True

def signal_handler(sig, frame):
    global running
    print('\nShutting down gracefully...')
    running = False

# Register signal handler for Ctrl+C
signal.signal(signal.SIGINT, signal_handler)

async def broadcast_tilt(websocket):
    print("Client connected!")
    with IMU() as imu:
        try:
            while running:
                accel = imu.latest_accel()
                if accel is not None:
                    data = {
                        "x": accel.x,
                        "y": accel.y,
                        "z": accel.z
                    }
                    await websocket.send(json.dumps(data))
                await asyncio.sleep(1/60)
        except websockets.exceptions.ConnectionClosed:
            print("Client disconnected.")
        except Exception as e:
            if running:
                print(f"Error: {e}")

async def main():
    print("Starting WebSocket server on ws://localhost:8765 SPU accelerometer data...")
    print("Remember to run with sudo!")
    
    server = await websockets.serve(broadcast_tilt, "localhost", 8765)
    
    # Run until the 'running' flag is set to False (e.g. by Ctrl+C)
    while running:
        await asyncio.sleep(0.5)
        
    server.close()
    await server.wait_closed()
    print("Server stopped.")

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        # Catch any stray interrupts
        pass
    finally:
        sys.exit(0)
