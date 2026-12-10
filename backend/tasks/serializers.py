from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from .models import Column, Task


class ColumnSerializer(serializers.ModelSerializer):
    class Meta:
        model = Column
        fields = ["id", "name", "position", "is_done"]
        read_only_fields = ["id", "position", "is_done"]


class TaskSerializer(serializers.ModelSerializer):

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

    def validate_labels(self, labels):

        return list(dict.fromkeys(labels))


class MoveSerializer(serializers.Serializer):
    column = serializers.PrimaryKeyRelatedField(queryset=Column.objects.all())
    index = serializers.IntegerField(min_value=0)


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
