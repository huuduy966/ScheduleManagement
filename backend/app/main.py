from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import router
from app.core.config import settings
from app.services.utility.errors import document_errors, register_error_handlers


class ScheduleAPI(FastAPI):
    def openapi(self):
        if self.openapi_schema is None:
            document_errors(super().openapi())
        return self.openapi_schema


def create_app() -> FastAPI:
    application = ScheduleAPI(title="Schedule Management API", version="1.0.0")
    register_error_handlers(application)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    application.include_router(router, prefix=settings.API_PREFIX)

    @application.get("/health", include_in_schema=False)
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return application


app = create_app()
