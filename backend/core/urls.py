from django.urls import path
from .views import (
    health, me, stats, global_search,
    folders, folder_detail, verify_pin,
    folder_shares, folder_share_detail,
    documents, document_detail, download_document,
    reserve_document, release_document,
    document_versions, upload_document_version, download_document_version,
    document_comments, document_comment_detail,
    activity_report, audit_logs, export_audit_logs_csv,
    bulk_download,
    totp_status, totp_setup, totp_verify_setup, totp_disable,
    admin_users, admin_user_detail,
    me_export, me_delete,
)
from .auth_views import register, login, verify_otp_login, resend_otp, logout, forgot_password, reset_password

urlpatterns = [
    # Utility
    path("health/", health),
    path("me/", me),
    path("stats/", stats),
    path("search/", global_search),

    # Auth
    path("auth/register/", register),
    path("auth/login/", login),
    path("auth/verify-otp/", verify_otp_login),
    path("auth/resend-otp/", resend_otp),
    path("auth/logout/", logout),
    path("auth/forgot-password/", forgot_password),
    path("auth/reset-password/", reset_password),

    # Folders
    path("folders/", folders),
    path("folders/<int:folder_id>/", folder_detail),
    path("folders/<int:folder_id>/verify-pin/", verify_pin),
    path("folders/<int:folder_id>/shares/", folder_shares),
    path("folders/<int:folder_id>/shares/<int:share_id>/", folder_share_detail),

    # Documents
    path("documents/", documents),
    path("documents/<int:doc_id>/", document_detail),
    path("documents/<int:doc_id>/download/", download_document),
    path("documents/<int:doc_id>/reserve/", reserve_document),
    path("documents/<int:doc_id>/release/", release_document),
    path("documents/<int:doc_id>/versions/", document_versions),
    path("documents/<int:doc_id>/upload-version/", upload_document_version),
    path("documents/<int:doc_id>/versions/<int:version_id>/download/", download_document_version),
    path("documents/<int:doc_id>/comments/", document_comments),
    path("documents/<int:doc_id>/comments/<int:comment_id>/", document_comment_detail),

    # Reports (manager only)
    path("reports/activity/", activity_report),
    path("reports/audit-logs/", audit_logs),
    path("reports/audit-logs/export/", export_audit_logs_csv),

    # Bulk download
    path("documents/bulk-download/", bulk_download),

    # TOTP
    path("auth/totp/status/", totp_status),
    path("auth/totp/setup/", totp_setup),
    path("auth/totp/verify-setup/", totp_verify_setup),
    path("auth/totp/disable/", totp_disable),

    # Admin — user management
    path("admin/users/", admin_users),
    path("admin/users/<int:user_id>/", admin_user_detail),

    # GDPR
    path("me/export/", me_export),
    path("me/delete/", me_delete),
]
