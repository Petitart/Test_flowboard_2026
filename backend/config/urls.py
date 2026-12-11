from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from tasks.views import (
    ColumnViewSet, TaskViewSet, csrf_token, current_user, login_view,
    logout_view, presence_heartbeat, register_view, users_view, user_role_view,
)

router = DefaultRouter()
router.register("columns", ColumnViewSet, basename="column")
router.register("tasks", TaskViewSet, basename="task")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/csrf/", csrf_token),
    path("api/auth/login/", login_view),
    path("api/auth/register/", register_view),
    path("api/auth/me/", current_user),
    path("api/auth/presence/", presence_heartbeat),
    path("api/auth/logout/", logout_view),
    path("api/users/", users_view),
    path("api/users/<int:pk>/", user_role_view),
    path("api/", include(router.urls)),
]
