from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import check_security, settings
from app.database.db import init_db, recover_interrupted_meetings


@asynccontextmanager
async def lifespan(app: FastAPI):
    check_security(settings)
    init_db()
    from app.database.db import SessionLocal as _Session
    from app.services import runtime_settings
    _db = _Session()
    try:
        runtime_settings.apply(_db)   # values saved on the Settings page override .env
        from app.services.platforms import load_apps
        load_apps(_db)
    finally:
        _db.close()
    from app.services.job_queue import get_queue
    queue = get_queue()
    queue.recover()                 # interrupted jobs -> queued again
    from app.services import meeting_bot
    meeting_bot.recover()           # bots cut off by a restart -> failed
    recover_interrupted_meetings()  # in-progress meetings with no job -> failed (press Retry)
    from app.database.db import SessionLocal, engine
    from app.services import search_service
    search_service.backfill(engine, SessionLocal)
    queue.start()
    from threading import Event, Thread
    stop = Event()
    worker = Thread(target=platform_routes.run_sync, args=(stop,), daemon=True, name="platform-sync")
    worker.start()
    imports = Thread(target=platform_routes.run_imports, args=(stop,), daemon=True, name="cloud-imports")
    imports.start()
    try:
        yield
    finally:
        stop.set()
        worker.join(timeout=5)
        imports.join(timeout=5)
        meeting_bot.stop_all()
        queue.stop()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.PROJECT_VERSION,
    lifespan=lifespan
)

# Allow the React client origins
origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


from app.api.routes.v1 import access_routes  # noqa: E402
from app.api.routes.v1 import (auth_routes, dashboard_routes, meeting_routes, odoo_routes,
                               projects_routes, settings_routes)


# =========================
# REGISTER ROUTES
# =========================

app.include_router(auth_routes.router)
app.include_router(meeting_routes.router)
app.include_router(odoo_routes.router)
app.include_router(dashboard_routes.router)
app.include_router(settings_routes.router)
app.include_router(projects_routes.router)
app.include_router(access_routes.router)
from app.api.routes.v1 import platform_routes
app.include_router(platform_routes.router)
from app.api.routes.v1 import bot_routes
app.include_router(bot_routes.router)


@app.get("/")
def health_check():
    return {"status": "active", "project": settings.PROJECT_NAME, "version": settings.PROJECT_VERSION}
