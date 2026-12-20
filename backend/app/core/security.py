from collections.abc import Callable
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings
from app.core.exceptions import ForbiddenActionError, UnauthorizedError
from app.domain.entities import AuthenticatedUser
from app.infrastructure.supabase_repos import create_anon_client, create_user_client

_bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Se requiere un token Bearer valido.")

    token = credentials.credentials
    anon_client = create_anon_client(settings)
    try:
        auth_resp = anon_client.auth.get_user(token)
    except Exception as exc:
        raise UnauthorizedError("Token invalido o expirado.") from exc

    if auth_resp is None or auth_resp.user is None:
        raise UnauthorizedError("Token invalido o expirado.")

    user_client = create_user_client(settings, token)
    profile_resp = (
        user_client.table("profiles")
        .select("id, business_id, full_name, role, is_active")
        .eq("id", str(auth_resp.user.id))
        .eq("is_active", True)
        .limit(1)
        .execute()
    )
    if not profile_resp.data:
        raise ForbiddenActionError("Tu usuario no tiene un perfil activo asignado.")

    profile = profile_resp.data[0]
    return AuthenticatedUser(
        id=UUID(profile["id"]),
        email=auth_resp.user.email,
        business_id=UUID(profile["business_id"]),
        full_name=profile["full_name"],
        role=profile["role"],
        access_token=token,
    )


def require_roles(*allowed_roles: str) -> Callable[..., AuthenticatedUser]:
    def _dependency(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role not in allowed_roles:
            raise ForbiddenActionError("No tienes permisos suficientes para esta accion.")
        return user

    return _dependency