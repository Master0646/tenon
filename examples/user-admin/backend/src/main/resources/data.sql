-- 示例数据：密码分别是 admin123、alice123、bob12345（BCrypt）
INSERT INTO users (username, email, password_hash, status, role_id, created_at) VALUES
  ('admin', 'admin@example.com', '$2a$10$KTVz6MJ7DjweJSmozZAp1.Zj4wbyYAKNcPNEOMVIMs7HuMAY1u/y2', 'ACTIVE', 1, '2026-01-01 09:00:00'),
  ('alice', 'alice@example.com', '$2a$10$gyTBUL4zMFafbv2CZR5lkuNiig8dhuTc40STYeYlabvnhCURiCbSq', 'ACTIVE', 2, '2026-01-02 09:00:00'),
  ('bob', 'bob@example.com', '$2a$10$0gSeM4C2XQ7Z6fj57uudL.i4QsMbPL/6X0N.bctHx4.r0XikbZ5be', 'DISABLED', 2, '2026-01-03 09:00:00');
