from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers
from .models import Column, Task, UserPresence


class ColumnSerializer(serializers.ModelSerializer):
    class Meta:
        model = Column
        fields = ["id", "name", "position", "is_done"]
        read_only_fields = ["id", "position", "is_done"]
        validators = []

    def validate_name(self, name):
        request = self.context.get("request")
        if request is None:
            return name

        columns = Column.objects.filter(owner=request.user, name__iexact=name)
        if self.instance is not None:
            columns = columns.exclude(pk=self.instance.pk)
        if columns.exists():
            raise serializers.ValidationError("Une colonne porte déjà ce nom dans votre espace.")
        return name

class TaskSerializer(serializers.ModelSerializer):
    column = serializers.PrimaryKeyRelatedField(queryset=Column.objects.none())

    labels = serializers.ListField(
        child=serializers.CharField(max_length=30, trim_whitespace=True),
        allow_empty=False,
        max_length=8,
    )

    class Meta:
        model = Task
        fields = [
            "id", "title", "description", "priority", "due_date",
            "labels", "column", "position",
        ]
        read_only_fields = ["id", "position"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None:
            self.fields["column"].queryset = Column.objects.filter(owner=request.user)

    def validate_labels(self, labels):

        return list(dict.fromkeys(labels))


class MoveSerializer(serializers.Serializer):
    column = serializers.PrimaryKeyRelatedField(queryset=Column.objects.none())
    index = serializers.IntegerField(min_value=0)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None:
            self.fields["column"].queryset = Column.objects.filter(owner=request.user)


class UserSummarySerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = get_user_model()
        fields = ["id", "username", "role", "is_online"]

    def get_role(self, user):
        return "admin" if user.is_staff else "member"

    def get_is_online(self, user):
        try:
            presence = user.presence
        except UserPresence.DoesNotExist:
            return False
        return presence.is_online and presence.last_seen >= timezone.now() - timedelta(minutes=2)


class ManagedUserCreateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False, min_length=8, max_length=128)
    role = serializers.ChoiceField(choices=["admin", "member"], default="member")

    def validate_username(self, username):
        if get_user_model().objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError("Ce nom d’utilisateur est déjà utilisé.")
        return username

    def validate(self, data):
        user = get_user_model()(username=data["username"])
        try:
            validate_password(data["password"], user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": error.messages})
        return data

    def create(self, validated_data):
        role = validated_data.pop("role")
        return get_user_model().objects.create_user(
            **validated_data,
            is_staff=role == "admin",
        )


class UserRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=["admin", "member"])

    def validate_role(self, role):
        request = self.context.get("request")
        if request is not None and self.instance.pk == request.user.pk and role != "admin":
            raise serializers.ValidationError("Vous ne pouvez pas retirer votre propre rôle administrateur.")
        if role == "member" and self.instance.is_staff and get_user_model().objects.filter(is_staff=True).count() == 1:
            raise serializers.ValidationError("Conservez au moins un administrateur.")
        return role

    def update(self, instance, validated_data):
        instance.is_staff = validated_data["role"] == "admin"
        if not instance.is_staff:
            instance.is_superuser = False
            instance.save(update_fields=["is_staff", "is_superuser"])
        else:
            instance.save(update_fields=["is_staff"])
        return instance


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False, min_length=8, max_length=128)
    password_confirmation = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    class Meta:
        model = get_user_model()
        fields = ["username", "password", "password_confirmation"]

    def validate_username(self, username):
        if get_user_model().objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError("Ce nom d’utilisateur est déjà utilisé.")
        return username

    def validate(self, data):
        if data["password"] != data["password_confirmation"]:
            raise serializers.ValidationError({"password_confirmation": "Les mots de passe ne correspondent pas."})
        try:
            validate_password(data["password"], user=get_user_model()(username=data["username"]))
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": error.messages})
        return data

    def create(self, validated_data):
        validated_data.pop("password_confirmation")

        return get_user_model().objects.create_user(**validated_data)
