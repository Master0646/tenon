# 示例：用户管理（Spring Boot + Vue）

不用装 MySQL：后端默认用内存数据库 H2，启动时建表并写入示例用户。

| 用户 | 密码 | 角色 | 状态 |
| --- | --- | --- | --- |
| admin | admin123 | ADMIN | 启用 |
| alice | alice123 | USER | 启用 |
| bob | bob12345 | USER | 已禁用 |

```bash
cd backend && mvn -q -B test              # 接口测试（JDK 17 及以上）
cd backend && mvn -q spring-boot:run      # 后端：http://localhost:8081
cd frontend && npm install && npm run dev # 前端：http://localhost:5173，/api 转发到后端
cd frontend && npm run build              # 前端构建
```

连本机 MySQL：先执行 `backend/src/main/resources/schema.sql`（需要示例用户再执行 `data.sql`），再用 `mvn spring-boot:run -Dspring-boot.run.profiles=mysql` 启动，连接参数见 `application-mysql.yml`。
