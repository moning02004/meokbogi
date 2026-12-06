from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from meokbogi_api.settings.database import database_from_env


def require_from(env):
    def require(name):
        if name not in env:
            raise ImproperlyConfigured(name)
        return env[name]
    return require


class DatabaseFromEnvTestCase(SimpleTestCase):

    def config(self, env):
        return database_from_env(require_from(env), env=env)

    def test_url_points_to_that_database(self):
        db = self.config({"DATABASE_URL": "postgres://meok%40bo:p%2Fw%3Ard@db.example.com:6543/meokbogi?sslmode=require"})
        self.assertEqual((db["USER"], db["PASSWORD"], db["HOST"], db["PORT"], db["NAME"]),
                         ("meok@bo", "p/w:rd", "db.example.com", "6543", "meokbogi"))
        self.assertEqual(db["OPTIONS"]["sslmode"], "require")
        self.assertIn("pool", db["OPTIONS"])

    def test_url_without_password_port_or_name(self):
        db = self.config({"DATABASE_URL": "postgresql://meokbogi@pg.internal"})
        self.assertEqual((db["USER"], db["PASSWORD"], db["HOST"], db["PORT"], db["NAME"]),
                         ("meokbogi", "", "pg.internal", "", "meokbogi"))

    def test_local_uses_bundled_postgres(self):
        env = {"DATABASE_URL": "local", "DB_NAME": "n", "DB_USER": "u", "DB_PASSWORD": "p"}
        db = self.config(env)
        self.assertEqual((db["HOST"], db["NAME"], db["USER"]), ("postgres", "n", "u"))
        self.assertEqual(self.config({**env, "DB_HOST": "pg", "DB_PORT": "5433"})["HOST"], "pg")

    def test_without_url_keeps_old_db_variables(self):
        env = {"DB_NAME": "n", "DB_USER": "u", "DB_PASSWORD": "p", "DB_HOST": "postgres", "DB_PORT": "5432"}
        db = self.config(env)
        self.assertEqual((db["HOST"], db["PORT"]), ("postgres", "5432"))
        with self.assertRaises(ImproperlyConfigured):
            self.config({"DATABASE_URL": "local"})

    def test_rejects_other_schemes(self):
        with self.assertRaises(ImproperlyConfigured):
            self.config({"DATABASE_URL": "mysql://u@h/db"})
        with self.assertRaises(ImproperlyConfigured):
            self.config({"DATABASE_URL": "postgres:///db"})
