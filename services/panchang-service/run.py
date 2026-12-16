"""Windows-safe launcher for the Panchang service.

psycopg's async driver cannot run on asyncio's default Windows ProactorEventLoop
(used by uvicorn's `--loop auto`). Set the SelectorEventLoop policy BEFORE uvicorn
creates its loop, then start the server programmatically. Use this on Windows dev
machines: `python run.py`.
"""
import sys
import asyncio

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import uvicorn

if __name__ == "__main__":
    # loop="asyncio" so uvicorn uses the policy we just set (not its own proactor setup)
    uvicorn.run("main:app", host="0.0.0.0", port=8000, loop="asyncio", reload=True)
