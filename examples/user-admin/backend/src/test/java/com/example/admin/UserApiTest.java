package com.example.admin;

import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** 接口测试：用内存数据库 H2 和 data.sql 里的示例用户（admin、alice、已禁用的 bob），每个测试结束后回滚 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class UserApiTest {
    @Autowired
    MockMvc mvc;

    private String login(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.read(body, "$.data.token");
    }

    @Test
    void loginRejectsWrongPasswordAndDisabledUser() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"admin\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("用户名或密码错误"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"bob\",\"password\":\"bob12345\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("用户已被禁用"));
    }

    @Test
    void userListNeedsTokenAndListsNewestFirst() throws Exception {
        mvc.perform(get("/api/users")).andExpect(status().isUnauthorized());
        String token = login("admin", "admin123");
        mvc.perform(get("/api/users").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(3))
                .andExpect(jsonPath("$.data.items[*].username", contains("bob", "alice", "admin")));
        mvc.perform(get("/api/users").param("keyword", "ali").header("Authorization", token))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.items[0].roleName").value("USER"));
    }

    @Test
    void adminDisablesUserWhoThenCannotLogIn() throws Exception {
        String token = login("admin", "admin123");
        mvc.perform(post("/api/users/2/disable").header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(get("/api/users/2").header("Authorization", token))
                .andExpect(jsonPath("$.data.status").value("DISABLED"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"alice\",\"password\":\"alice123\"}"))
                .andExpect(status().isForbidden());
        // 不能禁用自己
        mvc.perform(post("/api/users/1/disable").header("Authorization", token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("不能禁用当前登录的用户"));
    }
}
