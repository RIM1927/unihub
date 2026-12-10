// Test database (separate from dev). CI sets these through the workflow env.
process.env.DATABASE_URL ??= 'postgres://unihub_app:unihub_app_dev_pw@127.0.0.1:5432/unihub_test';
process.env.DATABASE_ADMIN_URL_TEST ??= 'postgres://postgres@127.0.0.1:5432/unihub_test';
process.env.APP_HASH_SECRET ??= 'test-secret-0123456789abcdef';
process.env.STORAGE_DIR ??= './.test-storage';
process.env.RATE_LIMIT_DISABLED = '1';
