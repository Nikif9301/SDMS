import csv
import io
import json
import mimetypes
import os
import zipfile
from django.conf import settings
from django.core.files.base import ContentFile
from django.http import HttpResponse
from django.utils import timezone
from datetime import timedelta
from cryptography.fernet import Fernet, InvalidToken

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework import status

from .models import Folder, FolderShare, Document, DocumentVersion, DocumentComment, AuditLog, log_action, CATEGORY_CHOICES
from .serializers import FolderSerializer, FolderShareSerializer, DocumentSerializer, AuditLogSerializer
from .permissions import IsManager, IsAdmin

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


# ──────────────────────────────────────────
# Permission helpers
# ──────────────────────────────────────────

def _get_folder_permission(user, folder_id):
    """Return 'owner' | 'edit' | 'view' | None for (user, folder)."""
    try:
        folder = Folder.objects.get(id=folder_id)
    except Folder.DoesNotExist:
        return None, None

    # Admins have unrestricted owner-level access to every folder
    if user.role == "admin":
        return folder, "owner"

    if folder.created_by == user:
        return folder, "owner"

    try:
        share = FolderShare.objects.get(folder=folder, shared_with=user)
        return folder, share.permission
    except FolderShare.DoesNotExist:
        if not folder.pin:
            return folder, "view"
        return folder, None


# ──────────────────────────────────────────
# Encryption helpers
# ──────────────────────────────────────────

def _fernet():
    key = getattr(settings, "ENCRYPTION_KEY", "")
    if not key:
        return None
    return Fernet(key.encode() if isinstance(key, str) else key)


def _encrypt_bytes(data: bytes) -> bytes:
    f = _fernet()
    return f.encrypt(data) if f else data


def _decrypt_bytes(data: bytes) -> bytes:
    f = _fernet()
    if f is None:
        return data
    try:
        return f.decrypt(data)
    except (InvalidToken, Exception):
        return data  # legacy unencrypted file — serve as-is


def _serialize_folder(folder, user, share=None):
    return FolderSerializer(
        folder,
        context={"request_user": user, "share": share}
    ).data


# ──────────────────────────────────────────
# Health / Me / Stats
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok"})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    u = request.user
    return Response({
        "id": u.id,
        "username": u.username,
        "email": u.email,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "role": u.role,
        "is_staff": u.is_staff,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def stats(request):
    user = request.user

    if user.role == "admin":
        folder_count = Folder.objects.count()
        doc_count = Document.objects.count()
        recent_count = Document.objects.filter(
            uploaded_at__gte=timezone.now() - timedelta(days=7)
        ).count()
        reserved_count = Document.objects.filter(is_reserved=True).count()
        docs_for_size = Document.objects.exclude(file="")
    else:
        owned_folder_ids = list(Folder.objects.filter(created_by=user).values_list("id", flat=True))
        shared_folder_ids = list(FolderShare.objects.filter(shared_with=user).values_list("folder_id", flat=True))
        public_folder_ids = list(
            Folder.objects.filter(pin__isnull=True)
            .exclude(id__in=owned_folder_ids + shared_folder_ids)
            .values_list("id", flat=True)
        )
        accessible_ids = owned_folder_ids + shared_folder_ids + public_folder_ids
        folder_count = len(set(accessible_ids))
        doc_count = Document.objects.filter(folder_id__in=accessible_ids).count()
        recent_count = Document.objects.filter(
            folder_id__in=accessible_ids,
            uploaded_at__gte=timezone.now() - timedelta(days=7),
        ).count()
        reserved_count = Document.objects.filter(folder_id__in=accessible_ids, is_reserved=True).count()
        docs_for_size = Document.objects.filter(folder_id__in=accessible_ids).exclude(file="")

    # Compute storage size in Python (FileField.size is not a DB column)
    storage_bytes = 0
    for doc in docs_for_size.only("file"):
        try:
            storage_bytes += doc.file.size
        except (OSError, ValueError):
            pass

    # Recent documents (last 8 accessible)
    if user.role == "admin":
        recent_docs_qs = Document.objects.select_related("folder", "uploaded_by").order_by("-uploaded_at")[:8]
    else:
        recent_docs_qs = Document.objects.filter(folder_id__in=accessible_ids).select_related(
            "folder", "uploaded_by"
        ).order_by("-uploaded_at")[:8]

    recent_docs = [
        {
            "id": d.id,
            "title": d.title,
            "category": d.category,
            "folder_name": d.folder.name,
            "uploaded_by": d.uploaded_by.email if d.uploaded_by else "",
            "uploaded_at": d.uploaded_at,
            "is_reserved": d.is_reserved,
        }
        for d in recent_docs_qs
    ]

    # Recent activity (last 10 audit log entries for this user, or all for admin)
    if user.role == "admin":
        activity_qs = AuditLog.objects.select_related("user").order_by("-timestamp")[:10]
    else:
        activity_qs = AuditLog.objects.filter(user=user).order_by("-timestamp")[:10]

    recent_activity = [
        {
            "action": a.action,
            "user_email": a.user_email,
            "timestamp": a.timestamp,
            "details": a.details,
        }
        for a in activity_qs
    ]

    def fmt_size(b):
        if b >= 1_073_741_824:
            return f"{b / 1_073_741_824:.1f} GB"
        if b >= 1_048_576:
            return f"{b / 1_048_576:.1f} MB"
        if b >= 1024:
            return f"{b / 1024:.1f} KB"
        return f"{b} B"

    return Response({
        "folders": folder_count,
        "documents": doc_count,
        "recent_uploads": recent_count,
        "reserved": reserved_count,
        "storage_used": fmt_size(storage_bytes),
        "storage_bytes": storage_bytes,
        "recent_docs": recent_docs,
        "recent_activity": recent_activity,
    })


# ──────────────────────────────────────────
# Global Search
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def global_search(request):
    """Search documents and folders across all accessible content."""
    q = request.GET.get("q", "").strip()
    if len(q) < 2:
        return Response({"documents": [], "folders": []})

    user = request.user

    # Build accessible folder id set
    if user.role == "admin":
        accessible_folder_ids = None  # None means all
    else:
        owned_ids = set(Folder.objects.filter(created_by=user).values_list("id", flat=True))
        shared_ids = set(FolderShare.objects.filter(shared_with=user).values_list("folder_id", flat=True))
        public_ids = set(Folder.objects.filter(pin__isnull=True).values_list("id", flat=True))
        accessible_folder_ids = owned_ids | shared_ids | public_ids

    # Search folders
    folder_qs = Folder.objects.filter(name__icontains=q)
    if accessible_folder_ids is not None:
        folder_qs = folder_qs.filter(id__in=accessible_folder_ids)
    folders_data = [
        {"id": f.id, "name": f.name, "has_pin": bool(f.pin), "created_at": f.created_at}
        for f in folder_qs[:10]
    ]

    # Search documents
    doc_qs = Document.objects.select_related("folder").filter(title__icontains=q)
    if accessible_folder_ids is not None:
        doc_qs = doc_qs.filter(folder_id__in=accessible_folder_ids)
    docs_data = [
        {
            "id": d.id,
            "title": d.title,
            "category": d.category,
            "folder_id": d.folder_id,
            "folder_name": d.folder.name,
            "uploaded_at": d.uploaded_at,
            "is_reserved": d.is_reserved,
        }
        for d in doc_qs[:20]
    ]

    log_action(user, "search", request=request, details={"query": q, "global": True})
    return Response({"documents": docs_data, "folders": folders_data})


# ──────────────────────────────────────────
# Folders
# ──────────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def folders(request):
    if request.method == "GET":
        if request.user.role == "admin":
            # Admin sees every folder as "owned"
            all_folders = Folder.objects.all().order_by("-created_at")
            owned_data = [_serialize_folder(f, request.user) for f in all_folders]
            return Response({"owned": owned_data, "shared": []})

        # Owned folders
        owned_qs = Folder.objects.filter(created_by=request.user).order_by("-created_at")
        owned_data = [_serialize_folder(f, request.user) for f in owned_qs]

        # Folders explicitly shared with this user
        shares_qs = (
            FolderShare.objects
            .filter(shared_with=request.user)
            .select_related("folder", "shared_by")
            .order_by("-created_at")
        )
        shared_data = [_serialize_folder(s.folder, request.user, share=s) for s in shares_qs]

        # Public folders: no pin, not owned by user, not explicitly shared with user
        excluded_ids = (
            list(owned_qs.values_list("id", flat=True)) +
            list(shares_qs.values_list("folder_id", flat=True))
        )
        public_qs = (
            Folder.objects
            .filter(pin__isnull=True)
            .exclude(id__in=excluded_ids)
            .order_by("-created_at")
        )
        public_data = [_serialize_folder(f, request.user) for f in public_qs]

        return Response({"owned": owned_data, "shared": shared_data, "public": public_data})

    # POST — create a new folder (owners only)
    serializer = FolderSerializer(data=request.data, context={"request_user": request.user})
    if serializer.is_valid():
        folder = serializer.save(created_by=request.user)
        log_action(request.user, "create_folder", request=request,
                   details={"folder_name": folder.name})
        return Response(_serialize_folder(folder, request.user), status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def folder_detail(request, folder_id):
    try:
        if request.user.role == "admin":
            folder = Folder.objects.get(id=folder_id)
        else:
            folder = Folder.objects.get(id=folder_id, created_by=request.user)
    except Folder.DoesNotExist:
        return Response({"error": "Folder not found."}, status=404)

    log_action(request.user, "delete_folder", request=request,
               details={"folder_name": folder.name})
    folder.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_pin(request, folder_id):
    folder, perm = _get_folder_permission(request.user, folder_id)
    if perm is None:
        return Response({"error": "Folder not found."}, status=404)

    if not folder.pin:
        return Response({"valid": True})

    from django.contrib.auth.hashers import check_password
    submitted = request.data.get("pin", "")
    if check_password(submitted, folder.pin):
        return Response({"valid": True})

    return Response({"valid": False, "error": "Incorrect PIN"}, status=400)


# ──────────────────────────────────────────
# Folder Sharing
# ──────────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def folder_shares(request, folder_id):
    """List shares or add a new share — owner or admin."""
    try:
        if request.user.role == "admin":
            folder = Folder.objects.get(id=folder_id)
        else:
            folder = Folder.objects.get(id=folder_id, created_by=request.user)
    except Folder.DoesNotExist:
        return Response({"error": "Folder not found or you are not the owner."}, status=404)

    if request.method == "GET":
        shares = folder.shares.select_related("shared_with")
        return Response(FolderShareSerializer(shares, many=True).data)

    # POST — share with a user
    email = request.data.get("email", "").strip().lower()
    permission = request.data.get("permission", FolderShare.PERM_VIEW)

    if not email:
        return Response({"error": "Email is required."}, status=400)
    if permission not in (FolderShare.PERM_VIEW, FolderShare.PERM_EDIT):
        return Response({"error": "Permission must be 'view' or 'edit'."}, status=400)
    if email == request.user.email.lower():
        return Response({"error": "You cannot share a folder with yourself."}, status=400)

    from django.contrib.auth import get_user_model
    User = get_user_model()
    try:
        target = User.objects.get(email__iexact=email)
    except User.DoesNotExist:
        return Response({"error": f"No user found with email {email}."}, status=404)

    share, created = FolderShare.objects.update_or_create(
        folder=folder,
        shared_with=target,
        defaults={"permission": permission, "shared_by": request.user},
    )

    log_action(request.user, "create_folder", request=request,
               details={"action": "share", "folder": folder.name,
                        "with": email, "permission": permission})

    return Response(
        FolderShareSerializer(share).data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def folder_share_detail(request, folder_id, share_id):
    """Revoke a share — owner or admin."""
    try:
        if request.user.role == "admin":
            folder = Folder.objects.get(id=folder_id)
        else:
            folder = Folder.objects.get(id=folder_id, created_by=request.user)
    except Folder.DoesNotExist:
        return Response({"error": "Folder not found or you are not the owner."}, status=404)

    try:
        share = FolderShare.objects.get(id=share_id, folder=folder)
    except FolderShare.DoesNotExist:
        return Response({"error": "Share not found."}, status=404)

    share.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


# ──────────────────────────────────────────
# Documents
# ──────────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def documents(request):
    if request.method == "GET":
        folder_id = request.GET.get("folder")
        if folder_id:
            _, perm = _get_folder_permission(request.user, folder_id)
            if perm is None:
                return Response({"error": "Folder not found or access denied."}, status=403)
            qs = Document.objects.filter(folder_id=folder_id).order_by("-uploaded_at")
        else:
            # All docs the user uploaded
            qs = Document.objects.filter(uploaded_by=request.user).order_by("-uploaded_at")

        category = request.GET.get("category")
        if category:
            qs = qs.filter(category=category)

        search = request.GET.get("search", "").strip()
        if search:
            qs = qs.filter(title__icontains=search)
            log_action(request.user, "search", request=request, details={"query": search})

        serializer = DocumentSerializer(qs, many=True, context={"request": request})
        return Response(serializer.data)

    # POST — upload
    folder_id = request.data.get("folder")
    title = request.data.get("title", "").strip()
    category = request.data.get("category", "other")
    file_obj = request.FILES.get("file")

    if not folder_id:
        return Response({"error": "Folder is required."}, status=400)
    if not file_obj:
        return Response({"error": "File is required."}, status=400)
    if file_obj.size > MAX_FILE_SIZE:
        return Response({"error": "File exceeds the 10 MB size limit."}, status=400)

    ext = os.path.splitext(file_obj.name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        return Response(
            {"error": "File type not allowed. Accepted: PDF, Word, Excel, JPG, PNG."},
            status=400,
        )

    folder, perm = _get_folder_permission(request.user, folder_id)
    if perm is None:
        return Response({"error": "Folder not found or access denied."}, status=403)
    if perm == "view":
        return Response({"error": "You have view-only access to this folder."}, status=403)

    if category not in dict(CATEGORY_CHOICES):
        category = "other"

    raw_bytes = file_obj.read()
    encrypted_file = ContentFile(_encrypt_bytes(raw_bytes), name=file_obj.name)

    doc = Document.objects.create(
        folder=folder,
        title=title or file_obj.name,
        file=encrypted_file,
        category=category,
        uploaded_by=request.user,
    )

    log_action(request.user, "upload", request=request, document=doc,
               details={"title": doc.title, "category": category, "size": len(raw_bytes)})

    return Response(DocumentSerializer(doc, context={"request": request}).data, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def document_detail(request, doc_id):
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)
    # Only the uploader or the folder owner can delete
    if doc.uploaded_by != request.user and perm != "owner":
        return Response({"error": "Only the uploader or folder owner can delete this document."}, status=403)

    log_action(request.user, "delete_doc", request=request,
               details={"title": doc.title})
    if doc.file:
        doc.file.delete(save=False)
    doc.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def download_document(request, doc_id):
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)

    log_action(request.user, "download", request=request, document=doc,
               details={"title": doc.title})

    raw_bytes = _decrypt_bytes(doc.file.read())
    content_type, _ = mimetypes.guess_type(doc.title)
    content_type = content_type or "application/octet-stream"
    response = HttpResponse(raw_bytes, content_type=content_type)
    response["Content-Disposition"] = f'inline; filename="{doc.title}"'
    return response


# ──────────────────────────────────────────
# Document reservation
# ──────────────────────────────────────────

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def reserve_document(request, doc_id):
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)
    if perm == "view":
        return Response({"error": "View-only users cannot reserve documents."}, status=403)

    if doc.is_reserved:
        who = doc.reserved_by.email if doc.reserved_by else "another user"
        return Response({"error": f"Document is already reserved by {who}."}, status=409)

    doc.is_reserved = True
    doc.reserved_by = request.user
    doc.reserved_at = timezone.now()
    doc.save(update_fields=["is_reserved", "reserved_by", "reserved_at"])

    log_action(request.user, "reserve", request=request, document=doc,
               details={"title": doc.title})
    return Response(DocumentSerializer(doc, context={"request": request}).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def release_document(request, doc_id):
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)
    if not doc.is_reserved:
        return Response({"error": "Document is not currently reserved."}, status=400)
    if doc.reserved_by != request.user and perm != "owner" and request.user.role != "manager":
        return Response({"error": "You cannot release a reservation made by another user."}, status=403)

    doc.is_reserved = False
    doc.reserved_by = None
    doc.reserved_at = None
    doc.save(update_fields=["is_reserved", "reserved_by", "reserved_at"])

    log_action(request.user, "release", request=request, document=doc,
               details={"title": doc.title})
    return Response(DocumentSerializer(doc, context={"request": request}).data)


# ──────────────────────────────────────────
# ──────────────────────────────────────────
# Document Versioning
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def document_versions(request, doc_id):
    """List all previous versions of a document."""
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)

    versions = doc.versions.select_related("uploaded_by").all()
    data = [
        {
            "id": v.id,
            "version_number": v.version_number,
            "title": v.title,
            "note": v.note,
            "uploaded_by": v.uploaded_by.email if v.uploaded_by else "",
            "uploaded_at": v.uploaded_at,
            "file_name": os.path.basename(v.file.name) if v.file else "",
        }
        for v in versions
    ]
    return Response({
        "current": {
            "version_number": doc.version,
            "title": doc.title,
            "uploaded_by": doc.uploaded_by.email if doc.uploaded_by else "",
            "uploaded_at": doc.uploaded_at,
        },
        "history": data,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def upload_document_version(request, doc_id):
    """Upload a new version of an existing document."""
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)
    if perm == "view":
        return Response({"error": "View-only users cannot upload versions."}, status=403)

    # If reserved, only the reserver (or owner/admin) can upload a new version
    if doc.is_reserved and doc.reserved_by != request.user and perm != "owner" and request.user.role != "admin":
        who = doc.reserved_by.email if doc.reserved_by else "another user"
        return Response({"error": f"Document is reserved by {who}. Release it first."}, status=409)

    file_obj = request.FILES.get("file")
    note = request.data.get("note", "").strip()

    if not file_obj:
        return Response({"error": "File is required."}, status=400)
    if file_obj.size > MAX_FILE_SIZE:
        return Response({"error": "File exceeds the 10 MB limit."}, status=400)

    ext = os.path.splitext(file_obj.name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        return Response({"error": "File type not allowed."}, status=400)

    # Archive the current version before replacing
    DocumentVersion.objects.create(
        document=doc,
        version_number=doc.version,
        file=doc.file,
        title=doc.title,
        uploaded_by=doc.uploaded_by,
        uploaded_at=doc.uploaded_at,
        note=note,
    )

    # Replace the document with the new encrypted file
    old_title = doc.title
    new_raw = file_obj.read()
    doc.file = ContentFile(_encrypt_bytes(new_raw), name=file_obj.name)
    doc.title = request.data.get("title", "").strip() or file_obj.name
    doc.version += 1
    doc.uploaded_by = request.user
    doc.uploaded_at = timezone.now()
    doc.save(update_fields=["file", "title", "version", "uploaded_by", "uploaded_at"])

    log_action(request.user, "upload", request=request, document=doc,
               details={"title": doc.title, "version": doc.version, "previous_title": old_title})

    return Response({
        "id": doc.id,
        "version": doc.version,
        "title": doc.title,
        "message": f"Version {doc.version} uploaded successfully.",
    }, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def download_document_version(request, doc_id, version_id):
    """Download a specific historical version."""
    try:
        ver = DocumentVersion.objects.get(id=version_id, document_id=doc_id)
    except DocumentVersion.DoesNotExist:
        return Response({"error": "Version not found."}, status=404)

    _, perm = _get_folder_permission(request.user, ver.document.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)

    log_action(request.user, "download", request=request, document=ver.document,
               details={"title": ver.title, "version": ver.version_number})

    raw_bytes = _decrypt_bytes(ver.file.read())
    content_type, _ = mimetypes.guess_type(ver.title)
    content_type = content_type or "application/octet-stream"
    response = HttpResponse(raw_bytes, content_type=content_type)
    response["Content-Disposition"] = f'attachment; filename="v{ver.version_number}_{ver.title}"'
    return response


# ──────────────────────────────────────────
# Document Comments
# ──────────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def document_comments(request, doc_id):
    try:
        doc = Document.objects.get(id=doc_id)
    except Document.DoesNotExist:
        return Response({"error": "Document not found."}, status=404)

    _, perm = _get_folder_permission(request.user, doc.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)

    if request.method == "GET":
        comments = doc.comments.select_related("user").all()
        data = [
            {
                "id": c.id,
                "content": c.content,
                "user_email": c.user.email,
                "user_name": f"{c.user.first_name} {c.user.last_name}".strip() or c.user.email,
                "created_at": c.created_at,
                "is_own": c.user == request.user,
            }
            for c in comments
        ]
        return Response(data)

    content = request.data.get("content", "").strip()
    if not content:
        return Response({"error": "Comment content is required."}, status=400)
    if len(content) > 1000:
        return Response({"error": "Comment must be 1000 characters or fewer."}, status=400)

    comment = DocumentComment.objects.create(
        document=doc, user=request.user, content=content
    )
    return Response({
        "id": comment.id,
        "content": comment.content,
        "user_email": request.user.email,
        "user_name": f"{request.user.first_name} {request.user.last_name}".strip() or request.user.email,
        "created_at": comment.created_at,
        "is_own": True,
    }, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def document_comment_detail(request, doc_id, comment_id):
    try:
        comment = DocumentComment.objects.select_related("document").get(
            id=comment_id, document_id=doc_id
        )
    except DocumentComment.DoesNotExist:
        return Response({"error": "Comment not found."}, status=404)

    _, perm = _get_folder_permission(request.user, comment.document.folder_id)
    if perm is None:
        return Response({"error": "Access denied."}, status=403)

    # Only the author, folder owner, or admin can delete
    if comment.user != request.user and perm != "owner" and request.user.role != "admin":
        return Response({"error": "You can only delete your own comments."}, status=403)

    comment.delete()
    return Response(status=204)


# ──────────────────────────────────────────
# TOTP (Authenticator App) Setup
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def totp_status(request):
    return Response({"totp_enabled": request.user.totp_enabled})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def totp_setup(request):
    """Generate a new TOTP secret and return the QR code as a base64 PNG."""
    import pyotp, qrcode, io, base64
    secret = pyotp.random_base32()
    uri = pyotp.totp.TOTP(secret).provisioning_uri(
        name=request.user.email,
        issuer_name="FilePilot"
    )
    # Generate QR code image
    qr = qrcode.QRCode(version=1, box_size=8, border=3)
    qr.add_data(uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode()

    # Store the secret temporarily (not enabled yet — user must verify first)
    request.user.totp_secret = secret
    request.user.save(update_fields=["totp_secret"])

    return Response({"qr_code": qr_b64, "secret": secret})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def totp_verify_setup(request):
    """Confirm TOTP code to activate authenticator app."""
    import pyotp
    code = request.data.get("code", "").strip()
    if not request.user.totp_secret:
        return Response({"error": "No TOTP setup in progress."}, status=400)
    totp = pyotp.TOTP(request.user.totp_secret)
    if not totp.verify(code, valid_window=1):
        return Response({"error": "Invalid code. Please try again."}, status=400)
    request.user.totp_enabled = True
    request.user.save(update_fields=["totp_enabled"])
    return Response({"message": "Authenticator app enabled successfully."})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def totp_disable(request):
    """Disable TOTP — requires a valid TOTP code or current password."""
    import pyotp
    code = request.data.get("code", "").strip()
    if not request.user.totp_enabled:
        return Response({"error": "Authenticator app is not enabled."}, status=400)
    totp = pyotp.TOTP(request.user.totp_secret)
    if not totp.verify(code, valid_window=1):
        return Response({"error": "Invalid code."}, status=400)
    request.user.totp_enabled = False
    request.user.totp_secret = None
    request.user.save(update_fields=["totp_enabled", "totp_secret"])
    return Response({"message": "Authenticator app disabled."})


# ──────────────────────────────────────────
# Admin — user management
# ──────────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdmin])
def admin_users(request):
    from django.contrib.auth import get_user_model
    User = get_user_model()

    if request.method == "GET":
        users = User.objects.all().order_by("email")
        data = [
            {
                "id": u.id,
                "email": u.email,
                "first_name": u.first_name,
                "last_name": u.last_name,
                "role": u.role,
                "is_active": u.is_active,
                "date_joined": u.date_joined,
                "last_login": u.last_login,
            }
            for u in users
        ]
        return Response(data)

    # POST — create a new user
    email = request.data.get("email", "").strip().lower()
    first_name = request.data.get("first_name", "").strip()
    last_name = request.data.get("last_name", "").strip()
    role = request.data.get("role", "engineer")
    password = request.data.get("password", "").strip()

    if not email:
        return Response({"error": "Email is required."}, status=400)
    if not password:
        return Response({"error": "Password is required."}, status=400)
    if role not in ("engineer", "manager", "admin"):
        return Response({"error": "Invalid role."}, status=400)
    if User.objects.filter(email__iexact=email).exists():
        return Response({"error": "A user with this email already exists."}, status=400)

    username = email.split("@")[0] + str(User.objects.count())
    u = User.objects.create_user(
        username=username, email=email, password=password,
        first_name=first_name, last_name=last_name, role=role,
    )
    log_action(request.user, "register", request=request,
               details={"created_email": email, "role": role})
    return Response({
        "id": u.id, "email": u.email,
        "first_name": u.first_name, "last_name": u.last_name,
        "role": u.role, "is_active": u.is_active,
        "date_joined": u.date_joined, "last_login": u.last_login,
    }, status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAuthenticated, IsAdmin])
def admin_user_detail(request, user_id):
    from django.contrib.auth import get_user_model
    User = get_user_model()

    try:
        target = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response({"error": "User not found."}, status=404)

    if request.method == "DELETE":
        if target == request.user:
            return Response({"error": "You cannot delete your own account."}, status=400)
        email = target.email
        target.delete()
        log_action(request.user, "delete_doc", request=request,
                   details={"deleted_user": email})
        return Response(status=204)

    # PATCH — update role / active status / password
    if "role" in request.data:
        new_role = request.data["role"]
        if new_role not in ("engineer", "manager", "admin"):
            return Response({"error": "Invalid role."}, status=400)
        target.role = new_role

    if "is_active" in request.data:
        if target == request.user:
            return Response({"error": "You cannot deactivate your own account."}, status=400)
        target.is_active = bool(request.data["is_active"])

    if "password" in request.data:
        new_pw = request.data["password"].strip()
        if len(new_pw) < 6:
            return Response({"error": "Password must be at least 6 characters."}, status=400)
        target.set_password(new_pw)
        target.active_jti = None  # force re-login

    target.save()
    log_action(request.user, "register", request=request,
               details={"updated_user": target.email})
    return Response({
        "id": target.id, "email": target.email,
        "first_name": target.first_name, "last_name": target.last_name,
        "role": target.role, "is_active": target.is_active,
        "date_joined": target.date_joined, "last_login": target.last_login,
    })


# ──────────────────────────────────────────
# Reports & Audit logs (managers only)
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated, IsManager])
def activity_report(request):
    since = timezone.now() - timedelta(days=30)
    logs = AuditLog.objects.filter(timestamp__gte=since)

    from django.db.models import Count
    by_action = logs.values("action").annotate(count=Count("id")).order_by("-count")

    daily = []
    for i in range(6, -1, -1):
        day = timezone.now().date() - timedelta(days=i)
        daily.append({
            "date": day.isoformat(),
            "uploads": AuditLog.objects.filter(action="upload", timestamp__date=day).count(),
            "downloads": AuditLog.objects.filter(action="download", timestamp__date=day).count(),
        })

    User = type(request.user)
    return Response({
        "totals": {
            "users": User.objects.filter(is_active=True).count(),
            "documents": Document.objects.count(),
            "folders": Folder.objects.count(),
        },
        "by_action": list(by_action),
        "daily_activity": daily,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsManager])
def export_audit_logs_csv(request):
    """Download all audit logs (last 90 days) as a CSV file."""
    cutoff = timezone.now() - timedelta(days=90)
    qs = AuditLog.objects.filter(timestamp__gte=cutoff).select_related("user", "document").order_by("-timestamp")

    action_filter = request.GET.get("action")
    if action_filter:
        qs = qs.filter(action=action_filter)
    user_filter = request.GET.get("user")
    if user_filter:
        qs = qs.filter(user_email__icontains=user_filter)

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Timestamp", "User Email", "Action", "IP Address", "Document", "Details"])
    for log in qs:
        writer.writerow([
            log.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            log.user_email or "",
            log.action,
            log.ip_address or "",
            str(log.document) if log.document else "",
            str(log.details) if log.details else "",
        ])

    response = HttpResponse(buffer.getvalue(), content_type="text/csv")
    filename = f"audit_log_{timezone.now().strftime('%Y%m%d_%H%M%S')}.csv"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    log_action(request.user, "download", request=request, details={"export": "audit_log_csv"})
    return response


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def bulk_download(request):
    """Return a ZIP archive of the requested document IDs."""
    doc_ids = request.data.get("ids", [])
    if not doc_ids or not isinstance(doc_ids, list):
        return Response({"error": "Provide a list of document IDs."}, status=400)
    if len(doc_ids) > 50:
        return Response({"error": "Maximum 50 documents per download."}, status=400)

    docs = Document.objects.filter(id__in=doc_ids)

    # Verify the user has access to every requested document
    accessible = []
    for doc in docs:
        _, perm = _get_folder_permission(request.user, doc.folder_id)
        if perm is not None:
            accessible.append(doc)

    if not accessible:
        return Response({"error": "No accessible documents found."}, status=403)

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        seen_names = {}
        for doc in accessible:
            if not doc.file:
                continue
            base_name = os.path.basename(doc.file.name)
            # Deduplicate filenames inside the ZIP
            if base_name in seen_names:
                seen_names[base_name] += 1
                name, ext = os.path.splitext(base_name)
                arc_name = f"{name}_{seen_names[base_name]}{ext}"
            else:
                seen_names[base_name] = 0
                arc_name = base_name
            try:
                zf.writestr(arc_name, _decrypt_bytes(doc.file.read()))
            except (FileNotFoundError, OSError):
                pass  # Skip missing files silently

    zip_buffer.seek(0)
    response = HttpResponse(zip_buffer.read(), content_type="application/zip")
    filename = f"documents_{timezone.now().strftime('%Y%m%d_%H%M%S')}.zip"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    log_action(request.user, "download", request=request,
               details={"bulk_download": len(accessible), "ids": [d.id for d in accessible]})
    return response


# ──────────────────────────────────────────
# GDPR — personal data export & account deletion
# ──────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me_export(request):
    """Return all personal data as a downloadable JSON file."""
    user = request.user

    folders_data = list(
        Folder.objects.filter(created_by=user).values("id", "name", "created_at")
    )
    docs_data = list(
        Document.objects.filter(uploaded_by=user).values(
            "id", "title", "category", "uploaded_at", "folder__name"
        )
    )
    comments_data = list(
        DocumentComment.objects.filter(user=user).values(
            "id", "content", "created_at", "document__title"
        )
    )
    logs_data = list(
        AuditLog.objects.filter(user=user).order_by("-timestamp").values(
            "action", "timestamp", "ip_address", "details"
        )
    )

    log_action(user, "download", request=request, details={"gdpr_export": True})

    payload = {
        "profile": {
            "id": user.id,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "date_joined": user.date_joined.isoformat(),
            "last_login": user.last_login.isoformat() if user.last_login else None,
        },
        "folders": folders_data,
        "documents": docs_data,
        "comments": comments_data,
        "audit_logs": logs_data,
        "exported_at": timezone.now().isoformat(),
    }

    response = HttpResponse(
        json.dumps(payload, default=str),
        content_type="application/json",
    )
    filename = f"my_data_{timezone.now().strftime('%Y%m%d')}.json"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def me_delete(request):
    """Permanently delete the requesting user's account and all their data (GDPR)."""
    user = request.user

    # Anonymize audit logs — preserve the record but break the personal link
    AuditLog.objects.filter(user=user).update(user=None)

    # Delete comments
    DocumentComment.objects.filter(user=user).delete()

    # Delete documents the user uploaded (across all folders they don't own)
    for doc in Document.objects.filter(uploaded_by=user).exclude(folder__created_by=user):
        if doc.file:
            try:
                doc.file.delete(save=False)
            except Exception:
                pass
    Document.objects.filter(uploaded_by=user).exclude(folder__created_by=user).delete()

    # Remove this user from all folder shares
    FolderShare.objects.filter(shared_with=user).delete()
    FolderShare.objects.filter(shared_by=user).delete()

    # Delete folders the user owns (cascade deletes their documents too)
    for folder in Folder.objects.filter(created_by=user):
        for doc in folder.documents.all():
            if doc.file:
                try:
                    doc.file.delete(save=False)
                except Exception:
                    pass
    Folder.objects.filter(created_by=user).delete()

    # Log the deletion before removing the account
    log_action(user, "delete_doc", request=request,
               details={"gdpr_self_deletion": True, "email": user.email})

    user.delete()
    return HttpResponse(status=204)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsManager])
def audit_logs(request):
    cutoff = timezone.now() - timedelta(days=90)
    qs = AuditLog.objects.filter(timestamp__gte=cutoff).select_related("user", "document")

    action = request.GET.get("action")
    if action:
        qs = qs.filter(action=action)

    user_email = request.GET.get("user")
    if user_email:
        qs = qs.filter(user_email__icontains=user_email)

    page = int(request.GET.get("page", 1))
    page_size = 50
    total = qs.count()
    serializer = AuditLogSerializer(qs[(page - 1) * page_size: page * page_size], many=True)
    return Response({"count": total, "page": page, "page_size": page_size, "results": serializer.data})
