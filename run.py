"""
Root Launcher for PHOENIX LEGENDS Backend.
==========================================
Enables launching directly from the root repository workspace.
"""

import sys
import os

backend_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend")
sys.path.insert(0, backend_path)

if __name__ == "__main__":
    import uvicorn
    print("=" * 60)
    print("=== PHOENIX LEGENDS Esports Backend Server ===")
    print("Titles: EA Sports FC & eFootball PES")
    print("Listening on: http://127.0.0.1:8000")
    print("Swagger Docs: http://127.0.0.1:8000/docs")
    print("ReDoc Docs:   http://127.0.0.1:8000/redoc")
    print("=" * 60)
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True, app_dir=backend_path)
