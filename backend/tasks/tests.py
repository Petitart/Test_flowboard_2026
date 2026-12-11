from datetime import timedelta

from rest_framework.test import APIClient, APITestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from .models import Column, Task, UserPresence


class BoardTests(APITestCase):
    def setUp(self):
        user = get_user_model().objects.create_user(username="board-user", password="test-password")
        self.client.force_authenticate(user=user)
        self.todo = Column.objects.get(name="À faire")
        self.doing = Column.objects.get(name="En cours")
        self.data = {
            "title": "Une tâche", "description": "", "priority": "haute",
            "due_date": "2026-12-20", "labels": ["Backend"], "column": self.todo.id,
        }

    def create_task(self, title):
        response = self.client.post("/api/tasks/", {**self.data, "title": title}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data["id"]

    def test_default_columns(self):
        response = self.client.get("/api/columns/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["name"] for row in response.data], ["À faire", "En cours", "Terminé"])
        self.assertTrue(response.data[2]["is_done"])
        self.assertFalse(response.data[0]["is_done"])

    def test_board_requires_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/api/tasks/")
        self.assertEqual(response.status_code, 403)

    def test_login_session_and_logout(self):
        self.client.force_authenticate(user=None)
        response = self.client.post(
            "/api/auth/login/",
            {"username": "board-user", "password": "test-password"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "board-user")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data)

    def test_login_and_board_writes_require_csrf(self):
        client = APIClient(enforce_csrf_checks=True)
        client.get("/api/auth/csrf/")
        self.assertEqual(
            client.post(
                "/api/auth/login/",
                {"username": "board-user", "password": "test-password"},
                format="json",
            ).status_code,
            403,
        )

        csrf_token = client.cookies["csrftoken"].value
        response = client.post(
            "/api/auth/login/",
            {"username": "board-user", "password": "test-password"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:4200",
        )
        self.assertEqual(response.status_code, 200)

        task_response = client.post(
            "/api/tasks/",
            self.data,
            format="json",
            HTTP_ORIGIN="http://localhost:4200",
        )
        self.assertEqual(task_response.status_code, 403)

    def test_crud(self):
        task_id = self.create_task("Première tâche")
        url = f"/api/tasks/{task_id}/"
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.patch(url, {"title": "Modifiée"}, format="json").status_code, 200)
        self.assertEqual(Task.objects.get(pk=task_id).title, "Modifiée")
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(Task.objects.filter(pk=task_id).exists())

    def test_validation(self):
        for invalid in [{"title": ""}, {"priority": "inconnue"}, {"labels": []}, {"due_date": "bad"}]:
            response = self.client.post("/api/tasks/", {**self.data, **invalid}, format="json")
            self.assertEqual(response.status_code, 400)

    def test_move_and_order(self):
        a = self.create_task("A")
        b = self.create_task("B")
        c = self.create_task("C")
        response = self.client.post(f"/api/tasks/{c}/move/", {"column": self.todo.id, "index": 0}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(self.todo.tasks.values_list("id", flat=True)), [c, a, b])
        response = self.client.post(f"/api/tasks/{a}/move/", {"column": self.doing.id, "index": 0}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(self.todo.tasks.values_list("id", flat=True)), [c, b])
        self.assertEqual(self.doing.tasks.get().id, a)

    def test_invalid_move(self):
        task_id = self.create_task("A")
        result = self.client.post(f"/api/tasks/{task_id}/move/", {"column": self.doing.id, "index": 20}, format="json")
        self.assertEqual(result.status_code, 400)
        self.assertEqual(Task.objects.get(pk=task_id).column, self.todo)

    def test_move_column_and_persist_order(self):
        response = self.client.post(
            f"/api/columns/{self.doing.id}/move/", {"index": 0}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        rows = self.client.get("/api/columns/").data
        self.assertEqual([row["name"] for row in rows], ["En cours", "À faire", "Terminé"])
        self.assertEqual([row["position"] for row in rows], [0, 1, 2])

    def test_move_column_rejects_invalid_index_and_other_owner(self):
        url = f"/api/columns/{self.doing.id}/move/"
        for index in [-1, 99, "incorrect", None]:
            self.assertEqual(self.client.post(url, {"index": index}, format="json").status_code, 400)
        other = get_user_model().objects.create_user(username="other-move-user", password="test-password")
        column = Column.objects.filter(owner=other).first()
        response = self.client.post(f"/api/columns/{column.pk}/move/", {"index": 0}, format="json")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.client.get("/api/columns/").data[0]["id"], self.todo.id)

    def test_column_crud(self):
        response = self.client.post("/api/columns/", {"name": "À vérifier"}, format="json")
        self.assertEqual(response.status_code, 201)
        url = f'/api/columns/{response.data["id"]}/'
        self.assertEqual(self.client.patch(url, {"name": "Vérification"}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.delete(f"/api/columns/{self.todo.id}/").status_code, 400)


class RegistrationTests(APITestCase):
    def setUp(self):
        self.data = {
            "username": "nouveau-membre",
            "password": "Espace-Fiable_2026!",
            "password_confirmation": "Espace-Fiable_2026!",
        }

    def test_register_creates_regular_user_and_session(self):
        response = self.client.post("/api/auth/register/", self.data, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(set(response.data), {"id", "username", "role", "is_online"})
        self.assertEqual(response.data["role"], "member")
        user = get_user_model().objects.get(username=self.data["username"])
        self.assertTrue(user.check_password(self.data["password"]))
        self.assertNotEqual(user.password, self.data["password"])
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.get("/api/tasks/").status_code, 200)
        self.assertEqual(self.client.get("/api/columns/").data[0]["name"], "À faire")
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        self.assertEqual(self.client.post("/api/auth/login/", {
            "username": self.data["username"], "password": self.data["password"],
        }, format="json").status_code, 200)

    def test_register_rejects_duplicate_username(self):
        get_user_model().objects.create_user(username="Nouveau-Membre", password="AutrePass!2026")
        response = self.client.post("/api/auth/register/", self.data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("username", response.data)
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_register_rejects_mismatched_passwords(self):
        response = self.client.post("/api/auth/register/", {
            **self.data, "password_confirmation": "UneAutreValeur!",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password_confirmation", response.data)
        self.assertFalse(get_user_model().objects.exists())

    def test_register_rejects_weak_password(self):
        response = self.client.post("/api/auth/register/", {
            **self.data, "password": "12345678", "password_confirmation": "12345678",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)
        self.assertFalse(get_user_model().objects.exists())

    def test_register_requires_csrf(self):
        client = APIClient(enforce_csrf_checks=True)
        client.get("/api/auth/csrf/")
        self.assertEqual(client.post("/api/auth/register/", self.data, format="json").status_code, 403)
        response = client.post("/api/auth/register/", self.data, format="json",
                               HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
                               HTTP_ORIGIN="http://localhost:4200")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(client.get("/api/auth/me/").status_code, 200)


class UserSpaceAndRoleTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            username="workspace-admin",
            password="Admin-Fiable_2026!",
            is_staff=True,
        )
        self.client.force_authenticate(user=self.admin)

    def test_users_have_isolated_columns_and_tasks(self):
        first_user = get_user_model().objects.create_user(username="first-user", password="SafePass!2026")
        first_column = Column.objects.get(owner=first_user, name="À faire")
        task = Task.objects.create(
            title="Privée",
            due_date="2026-12-20",
            column=first_column,
        )
        second_user = get_user_model().objects.create_user(username="second-user", password="SafePass!2026")
        second_columns = Column.objects.filter(owner=second_user)

        self.client.force_authenticate(user=second_user)
        self.assertEqual(self.client.get("/api/tasks/").data, [])
        self.assertEqual(
            {column["id"] for column in self.client.get("/api/columns/").data},
            set(second_columns.values_list("id", flat=True)),
        )
        self.assertNotEqual(
            set(second_columns.values_list("id", flat=True)),
            set(Column.objects.filter(owner=first_user).values_list("id", flat=True)),
        )
        self.assertEqual(self.client.get(f"/api/tasks/{task.pk}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/columns/{first_column.pk}/").status_code, 404)
        response = self.client.post("/api/tasks/", {
            "title": "Accès interdit",
            "description": "",
            "priority": "moyenne",
            "due_date": "2026-12-20",
            "labels": ["Test"],
            "column": first_column.pk,
        }, format="json")
        self.assertEqual(response.status_code, 400)
        own_task = Task.objects.create(
            title="À déplacer",
            due_date="2026-12-20",
            column=second_columns.get(name="À faire"),
        )
        response = self.client.post(
            f"/api/tasks/{own_task.pk}/move/",
            {"column": first_column.pk, "index": 0},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_admin_can_create_users_and_assign_roles(self):
        response = self.client.post("/api/users/", {
            "username": "managed-member",
            "password": "Safe-Member_2026!",
            "role": "member",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["role"], "member")
        member = get_user_model().objects.get(username="managed-member")
        self.assertFalse(member.is_staff)
        self.assertEqual(Column.objects.filter(owner=member).count(), 3)

        response = self.client.patch(f"/api/users/{member.pk}/", {"role": "admin"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["role"], "admin")
        member.refresh_from_db()
        self.assertTrue(member.is_staff)

    def test_admin_user_list_reports_live_and_stale_presence(self):
        online_user = get_user_model().objects.create_user(username="online-user", password="SafePass!2026")
        stale_user = get_user_model().objects.create_user(username="stale-user", password="SafePass!2026")
        UserPresence.objects.create(user=online_user, is_online=True, last_seen=timezone.now())
        UserPresence.objects.create(
            user=stale_user,
            is_online=True,
            last_seen=timezone.now() - timedelta(minutes=3),
        )

        response = self.client.get("/api/users/")

        self.assertEqual(response.status_code, 200)
        statuses = {user["username"]: user["is_online"] for user in response.data}
        self.assertTrue(statuses["online-user"])
        self.assertFalse(statuses["stale-user"])
        self.assertFalse(statuses["workspace-admin"])

    def test_presence_heartbeat_and_logout_update_online_status(self):
        user = get_user_model().objects.create_user(username="presence-user", password="SafePass!2026")
        self.client.force_authenticate(user=user)

        response = self.client.post("/api/auth/presence/")

        self.assertEqual(response.status_code, 204)
        presence = UserPresence.objects.get(user=user)
        self.assertTrue(presence.is_online)
        self.assertLess(timezone.now() - presence.last_seen, timedelta(seconds=5))

        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        presence.refresh_from_db()
        self.assertFalse(presence.is_online)

    def test_members_cannot_manage_users_and_last_admin_cannot_be_demoted(self):
        member = get_user_model().objects.create_user(username="ordinary-member", password="SafePass!2026")
        self.client.force_authenticate(user=member)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)

        self.client.force_authenticate(user=self.admin)
        response = self.client.patch(f"/api/users/{self.admin.pk}/", {"role": "member"}, format="json")
        self.assertEqual(response.status_code, 400)
