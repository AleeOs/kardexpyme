from fastapi import Depends

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.domain.entities import AuthenticatedUser
from app.infrastructure.supabase_repos import SupabaseQuoteRepository, create_user_client


def get_quote_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> SupabaseQuoteRepository:
    client = create_user_client(settings, user.access_token)
    return SupabaseQuoteRepository(client=client, business_id=user.business_id)