from django.db import IntegrityError, transaction
from django.db.models import Max
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from .models import Column, Task, UserPresence, is_done_column_name
from .serializers import (
    ColumnSerializer, TaskSerializer, MoveSerializer, RegisterSerializer,
    UserSummarySerializer, ManagedUserCreateSerializer, UserRoleSerializer,
)


def user_summary(user):
    return UserSummarySerializer(user).data


@api_view(["GET"])
@permission_classes([AllowAny])
def csrf_token(request):
    from django.middleware.csrf import get_token

    get_token(request)
    return Response({"detail": "CSRF cookie set."})


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    username = request.data.get("username")
    password = request.data.get("password")
    if not isinstance(username, str) or not isinstance(password, str) or not username or not password:
        return Response({"detail": "Saisissez votre nom d’utilisateur et votre mot de passe."},
                        status=status.HTTP_400_BAD_REQUEST)

    user = authenticate(request, username=username, password=password)
    if user is None:
        return Response({"detail": "Identifiant ou mot de passe invalide."},
                        status=status.HTTP_401_UNAUTHORIZED)

    login(request, user)
    return Response(user_summary(user))



login_view = csrf_protect(login_view)
login_view.csrf_exempt = False


@api_view(["POST"])
@permission_classes([AllowAny])
def register_view(request):
    if request.user.is_authenticated:
        return Response({"detail": "Déconnectez-vous avant de créer un autre compte."}, status=400)

    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            user = serializer.save()
    except IntegrityError:
        return Response({"username": ["Ce nom d’utilisateur est déjà utilisé."]}, status=400)


    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return Response(user_summary(user), status=status.HTTP_201_CREATED)



register_view = csrf_protect(register_view)
register_view.csrf_exempt = False


@api_view(["GET"])
@permission_classes([AllowAny])
def current_user(request):

    if not request.user.is_authenticated:
        return Response(None)
    return Response(user_summary(request.user))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def presence_heartbeat(request):
    UserPresence.objects.update_or_create(
        user=request.user,
        defaults={"is_online": True, "last_seen": timezone.now()},
    )
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def users_view(request):
    if request.method == "GET":
        users = get_user_model().objects.select_related("presence").order_by("username", "pk")
        return Response(UserSummarySerializer(users, many=True).data)

    serializer = ManagedUserCreateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            user = serializer.save()
    except IntegrityError:
        return Response({"username": ["Ce nom d’utilisateur est déjà utilisé."]}, status=status.HTTP_400_BAD_REQUEST)
    return Response(user_summary(user), status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAdminUser])
def user_role_view(request, pk):
    user = get_object_or_404(get_user_model(), pk=pk)
    serializer = UserRoleSerializer(user, data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    return Response(user_summary(serializer.save()))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    UserPresence.objects.filter(user=request.user).update(is_online=False)
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


def next_position(queryset):
    maximum = queryset.aggregate(maximum=Max("position"))["maximum"]
    return 0 if maximum is None else maximum + 1


class ColumnViewSet(viewsets.ModelViewSet):
    serializer_class = ColumnSerializer

    def get_queryset(self):
        return Column.objects.filter(owner=self.request.user)

    @transaction.atomic
    def perform_create(self, serializer):
        name = serializer.validated_data["name"]
        is_done = is_done_column_name(name)
        if is_done:
            Column.objects.filter(owner=self.request.user, is_done=True).update(is_done=False)
        serializer.save(
            owner=self.request.user,
            position=next_position(Column.objects.filter(owner=self.request.user)),
            is_done=is_done,
        )

    @transaction.atomic
    def perform_update(self, serializer):
        name = serializer.validated_data.get("name", serializer.instance.name)
        is_done = is_done_column_name(name)
        if is_done:
            Column.objects.filter(owner=self.request.user, is_done=True).exclude(pk=serializer.instance.pk).update(is_done=False)
        serializer.save(is_done=is_done)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def move(self, request, pk=None):
        column = self.get_object()
        validator = serializers.IntegerField(min_value=0)
        index = validator.run_validation(request.data.get("index"))
        columns = list(self.get_queryset().exclude(pk=column.pk))
        if index > len(columns):
            return Response({"detail": "Position invalide."}, status=400)
        columns.insert(index, column)
        for position, item in enumerate(columns):
            item.position = position
        Column.objects.bulk_update(columns, ["position"])
        return Response(self.get_serializer(column).data)

    def destroy(self, request, *args, **kwargs):
        column = self.get_object()
        if column.is_done or Column.objects.filter(owner=request.user).count() <= 3:
            return Response(
                {"detail": "Conservez au moins trois colonnes, dont la colonne terminée."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if column.tasks.exists():
            return Response(
                {"detail": "Déplacez les tâches avant de supprimer la colonne."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer

    def get_queryset(self):
        return Task.objects.filter(column__owner=self.request.user)

    def perform_create(self, serializer):
        column = serializer.validated_data["column"]
        serializer.save(position=next_position(column.tasks.all()))

    def perform_update(self, serializer):
        old_column = serializer.instance.column
        new_column = serializer.validated_data.get("column", old_column)
        if new_column != old_column:
            serializer.save(position=next_position(new_column.tasks.all()))
        else:
            serializer.save()

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def move(self, request, pk=None):
        task = self.get_object()
        data = MoveSerializer(data=request.data, context={"request": request})
        data.is_valid(raise_exception=True)

        destination = data.validated_data["column"]
        index = data.validated_data["index"]
        source = task.column


        cards = list(destination.tasks.exclude(pk=task.pk))
        if index > len(cards):
            return Response({"detail": "Position invalide."}, status=400)
        cards.insert(index, task)


        for position, card in enumerate(cards):
            card.column = destination
            card.position = position
            card.save(update_fields=["column", "position"])


        if source != destination:
            for position, card in enumerate(source.tasks.all()):
                card.position = position
                card.save(update_fields=["position"])

        return Response(TaskSerializer(task).data)
