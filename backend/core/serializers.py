from rest_framework import serializers
from .models import Folder, FolderShare, Document, AuditLog


class FolderShareSerializer(serializers.ModelSerializer):
    shared_with_email = serializers.EmailField(source="shared_with.email", read_only=True)
    shared_with_name = serializers.SerializerMethodField()

    class Meta:
        model = FolderShare
        fields = ["id", "shared_with_email", "shared_with_name", "permission", "created_at"]

    def get_shared_with_name(self, obj):
        u = obj.shared_with
        full = f"{u.first_name} {u.last_name}".strip()
        return full or u.email


class FolderSerializer(serializers.ModelSerializer):
    has_pin = serializers.SerializerMethodField()
    # These are injected at serialization time via context
    is_owner = serializers.SerializerMethodField()
    permission = serializers.SerializerMethodField()
    shared_by_email = serializers.SerializerMethodField()
    shares = serializers.SerializerMethodField()

    class Meta:
        model = Folder
        fields = [
            "id", "name", "pin", "has_pin",
            "is_owner", "permission", "shared_by_email", "shares",
            "created_by", "created_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "has_pin",
                            "is_owner", "permission", "shared_by_email", "shares"]
        extra_kwargs = {
            "pin": {"write_only": True, "required": False, "allow_blank": True}
        }

    def get_has_pin(self, obj):
        return bool(obj.pin)

    def get_is_owner(self, obj):
        user = self.context.get("request_user")
        if not user:
            return False
        # Admins are treated as owner of every folder
        if user.role == "admin":
            return True
        return obj.created_by_id == user.id

    def get_permission(self, obj):
        user = self.context.get("request_user")
        if not user:
            return None
        # Admins have full owner-level access everywhere
        if user.role == "admin":
            return "owner"
        if obj.created_by_id == user.id:
            return "owner"
        share = self.context.get("share")
        if share:
            return share.permission
        # No explicit share — public (no pin) folders are viewable by everyone
        if not obj.pin:
            return "view"
        return None

    def get_shared_by_email(self, obj):
        share = self.context.get("share")
        return share.shared_by.email if share else None

    def get_shares(self, obj):
        user = self.context.get("request_user")
        if not user:
            return []
        # Admin and owner can see shares
        if user.role == "admin" or obj.created_by_id == user.id:
            return FolderShareSerializer(
                obj.shares.select_related("shared_with"), many=True
            ).data
        return []

    def create(self, validated_data):
        pin = validated_data.pop("pin", "") or ""
        folder = Folder(**validated_data)
        if pin:
            from django.contrib.auth.hashers import make_password
            folder.pin = make_password(pin)
        else:
            folder.pin = None
        folder.save()
        return folder


class DocumentSerializer(serializers.ModelSerializer):
    reserved_by_email = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = [
            "id",
            "folder",
            "title",
            "category",
            "uploaded_by",
            "uploaded_at",
            "version",
            "is_reserved",
            "reserved_by_email",
            "reserved_at",
        ]
        read_only_fields = [
            "id", "uploaded_by", "uploaded_at", "version",
            "is_reserved", "reserved_by_email", "reserved_at",
        ]

    def get_reserved_by_email(self, obj):
        return obj.reserved_by.email if obj.reserved_by else None


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = [
            "id",
            "user_email",
            "action",
            "document",
            "ip_address",
            "timestamp",
            "details",
        ]
