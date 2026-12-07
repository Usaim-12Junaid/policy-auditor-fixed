from fastapi import APIRouter
from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.audits import router as audits_router
from app.api.v1.endpoints.rules import router as rules_router
from app.api.v1.endpoints.targets import router as targets_router
from app.api.v1.endpoints.scans import router as scans_router
from app.api.v1.endpoints.policies import router as policies_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(auth_router)
api_v1_router.include_router(targets_router)
api_v1_router.include_router(rules_router)
api_v1_router.include_router(audits_router)
api_v1_router.include_router(scans_router)
api_v1_router.include_router(policies_router)
