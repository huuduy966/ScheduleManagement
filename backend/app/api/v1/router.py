from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.groups import router as groups_router
from app.api.v1.personal import router as personal_router
from app.api.v1.sync import router as sync_router

router = APIRouter()
router.include_router(auth_router)
router.include_router(personal_router)
router.include_router(groups_router)
router.include_router(sync_router)
