import logging
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from app.api.routes import router
from app.core.config import get_settings
from app.core.exceptions import DomainError
from app.core.rate_limit import SlidingWindowRateLimiter, extract_client_ip

logger = logging.getLogger("kardexpyme")


def create_app() -> FastAPI:
    settings = get_settings()
    general_limiter = SlidingWindowRateLimiter(max_requests=120, window_seconds=60)
    export_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60)

    app = FastAPI(
        title="KardexPyme API",
        version="1.0.0",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def security_and_rate_limit(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        if request.method != "OPTIONS" and request.url.path != "/health":
            client_ip = extract_client_ip(request)
            is_export = request.url.path.endswith(("/document", "/excel"))
            limiter = export_limiter if is_export else general_limiter
            allowed, retry_after = limiter.is_allowed(f"{client_ip}:{'export' if is_export else 'api'}")
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Demasiadas solicitudes. Intenta de nuevo en unos segundos."},
                    headers={"Retry-After": str(retry_after)},
                )

        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response

    @app.exception_handler(DomainError)
    async def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Error inesperado en la API", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "Ocurrio un error interno del servidor."},
        )

    app.include_router(router)
    return app


app = create_app()