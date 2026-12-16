// Integration tests run against the cobuy_test database as the least-privileged app role.
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgres://cobuy_app:cobuy_app_dev@localhost:5432/cobuy_test";
process.env.TEST_OWNER_DATABASE_URL ??= "postgres://cobuy_owner:cobuy_owner_dev@localhost:5432/cobuy_test";
process.env.APP_URL ??= "http://localhost:3000";
process.env.RATE_LIMIT_SECRET ??= "test-only-secret-test-only-secret-0000";
process.env.EMAIL_TRANSPORT ??= "console";
process.env.FIELD_ENCRYPTION_KEY ??= "v1:dGVzdC1vbmx5LWZpZWxkLWtleS10ZXN0LW9ubHktMDA=";
