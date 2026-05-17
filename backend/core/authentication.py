from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken


class SingleSessionJWTAuthentication(JWTAuthentication):
    """
    Extends SimpleJWT authentication to enforce single active session per user.
    Each login stores the token's JTI in user.active_jti.
    Any request carrying an older token (different JTI) is rejected.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        jti = str(validated_token.get("jti", ""))

        if not user.active_jti or user.active_jti != jti:
            raise InvalidToken(
                "This session is no longer valid. Please log in again."
            )

        return user
