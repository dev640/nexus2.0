package com.nexus.backend.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.MailSendException;
import org.springframework.mail.MailSender;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "jwt.secret=test-only-invitation-secret-0123456789abcdef",
    "nexus.supabase.url=", "nexus.supabase.service-role-key=",
    "nexus.auth.rate-limit.max-requests=1000", "nexus.global.rate-limit.max-requests=1000",
    "nexus.invitations.frontend-origin=https://nexus.invalid"
})
@AutoConfigureMockMvc
class CompanyInvitationFlowTest {
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String BASE = "/api/admin/invitations";
    private static final String PUBLIC = "/api/auth/invitations/accept";
    private static final String PASSWORD = "invitation-test-password";
    private static final String EMAIL = "recipient@example.invalid";

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        POSTGRES.start();
        props.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        props.add("spring.datasource.username", POSTGRES::getUsername);
        props.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcClient db;
    @MockitoBean MailSender mail;
    private long company;

    @BeforeEach
    void setup() {
        db.sql("DELETE FROM company_invitations").update();
        // Separate users/companies across cases without deleting accounts that
        // are referenced by other application tables.
        company = db.sql("INSERT INTO companies(name) VALUES (?) RETURNING id")
            .param("Invitations " + UUID.randomUUID()).query(Long.class).single();
    }

    @Test
    void onlyOperatorsCanCreateTrackCountOrRevoke() throws Exception {
        for (var request : new MockHttpServletRequestBuilder[]{
            create(EMAIL, "ADMIN"), get(BASE), get(BASE + "/pending-count"), post(BASE + "/1/revoke")
        }) {
            mvc.perform(request).andExpect(status().isUnauthorized());
            mvc.perform(request.with(user("tenant").roles("ADMIN"))).andExpect(status().isForbidden());
        }
        operator(create(EMAIL, "SUPER_ADMIN")).andExpect(status().isBadRequest());
        verifyNoInteractions(mail);
    }

    @Test
    void concurrentRedemptionCreatesOneAccountWithOnlyTheIssuedIdentity() throws Exception {
        String email = "new-member@example.invalid";
        String response = operator(create(email.toUpperCase(java.util.Locale.ROOT), "MANAGER"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("PENDING"))
            .andReturn().getResponse().getContentAsString();
        var sent = sentMessage();
        assertThat(sent.getTo()).containsExactly(email);
        assertThat(sent.getText()).contains("https://nexus.invalid/invitation", "MANAGER", "expires");
        String code = codeIn(sent);
        assertThat(response).doesNotContain(code, "code_hash", "codeHash", "password");
        assertThat(db.sql("SELECT code_hash FROM company_invitations").query(String.class).single())
            .matches("[0-9a-f]{64}");
        operator(get(BASE)).andExpect(status().isOk()).andExpect(jsonPath("$[0].invitedBy").value("operator"));
        operator(get(BASE + "/pending-count")).andExpect(content().string("1"));
        operator(create(email, "ADMIN")).andExpect(status().isBadRequest());

        var ready = new CountDownLatch(2);
        Callable<Integer> accept = () -> {
            ready.countDown();
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            return mvc.perform(accept(code)).andReturn().getResponse().getStatus();
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(accept);
            var second = pool.submit(accept);
            assertThat(java.util.List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(204, 400);
        }
        operator(get(BASE)).andExpect(jsonPath("$[0].status").value("ACCEPTED"))
            .andExpect(jsonPath("$[0].acceptedAt").isString());
        operator(get(BASE + "/pending-count")).andExpect(content().string("0"));
        assertThat(db.sql("SELECT company_id FROM users WHERE email = ? AND role = 'MANAGER' AND employee_code IS NOT NULL")
            .param(email).query(Long.class).single()).isEqualTo(company);
        mvc.perform(json("/api/auth/login", Map.of("email", email, "password", PASSWORD))).andExpect(status().isOk());
    }

    @Test
    void expiredRevokedAndSuspendedOffersCannotProvision() throws Exception {
        long id = issue(EMAIL);
        String code = codeIn(sentMessage());
        db.sql("UPDATE companies SET status = 'SUSPENDED' WHERE id = ?").param(company).update();
        mvc.perform(accept(code)).andExpect(status().isBadRequest());
        operator(create("other@example.invalid", "ADMIN")).andExpect(status().isBadRequest());
        db.sql("UPDATE companies SET status = 'ACTIVE' WHERE id = ?").param(company).update();
        db.sql("UPDATE company_invitations SET created_at = now() - interval '3 days', expires_at = now() - interval '1 day' WHERE id = ?").param(id).update();
        mvc.perform(accept(code)).andExpect(status().isBadRequest());
        operator(get(BASE)).andExpect(jsonPath("$[0].status").value("EXPIRED"));
        operator(get(BASE + "/pending-count")).andExpect(content().string("0"));

        clearInvocations(mail);
        long replacement = issue(EMAIL);
        String replacementCode = codeIn(sentMessage());
        assertThat(replacementCode).isNotEqualTo(code);
        operator(post(BASE + "/" + replacement + "/revoke")).andExpect(status().isNoContent());
        mvc.perform(accept(replacementCode)).andExpect(status().isBadRequest());
        operator(get(BASE)).andExpect(jsonPath("$[0].status").value("REVOKED"));
        assertThat(db.sql("SELECT count(*) FROM users WHERE email = ?").param(EMAIL).query(Long.class).single()).isZero();
    }

    @Test
    void deliveryFailureIsReportedAndLeavesAnInactiveRetryableRecord() throws Exception {
        doThrow(new MailSendException("test sink unavailable")).when(mail).send(any(SimpleMailMessage.class));
        operator(create(EMAIL, "VIEWER")).andExpect(status().isBadGateway())
            .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("could not be sent")));
        assertThat(db.sql("SELECT status FROM company_invitations WHERE email = ?")
            .param(EMAIL).query(String.class).single()).isEqualTo("DELIVERY_FAILED");
        operator(get(BASE + "/pending-count")).andExpect(content().string("0"));
        reset(mail);
        issue(EMAIL);
        operator(get(BASE + "/pending-count")).andExpect(content().string("1"));
    }

    @Test
    void accountCreatedAfterIssuanceCannotBeReassignedOrHaveItsPasswordChanged() throws Exception {
        String email = "existing@example.invalid";
        issue(email);
        String code = codeIn(sentMessage());
        db.sql("INSERT INTO users(name, email, role, password, employee_code, company_id) VALUES ('Existing', ?, 'VIEWER', 'unchanged', 'NX-0010', ?)")
            .params(email, company).update();
        mvc.perform(accept(code)).andExpect(status().isBadRequest());
        assertThat(db.sql("SELECT password FROM users WHERE email = ? AND role = 'VIEWER'").param(email).query(String.class).single())
            .isEqualTo("unchanged");
        operator(get(BASE)).andExpect(jsonPath("$[0].status").value("PENDING"));
        operator(create(email, "ADMIN")).andExpect(status().isConflict());
    }

    private long issue(String email) throws Exception {
        var response = operator(create(email, "MEMBER")).andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("PENDING")).andReturn().getResponse();
        return JSON.readTree(response.getContentAsString()).get("id").asLong();
    }

    private SimpleMailMessage sentMessage() {
        var captured = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail).send(captured.capture());
        return captured.getValue();
    }

    private static String codeIn(SimpleMailMessage message) {
        var matcher = Pattern.compile("(?m)^([A-Za-z0-9_-]{43})$").matcher(message.getText());
        assertThat(matcher.find()).isTrue();
        return matcher.group(1);
    }

    private ResultActions operator(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.with(user("operator").roles("SUPER_ADMIN")));
    }

    private MockHttpServletRequestBuilder create(String email, String role) throws Exception {
        return json(BASE, Map.of("email", email, "role", role, "companyId", company));
    }

    private static MockHttpServletRequestBuilder accept(String code) throws Exception {
        return json(PUBLIC, Map.of("code", code, "name", "Invited Person", "password", PASSWORD,
            "companyId", -1, "role", "SUPER_ADMIN", "email", "unrelated@example.invalid"));
    }

    private static MockHttpServletRequestBuilder json(String path, Map<String, ?> body) throws Exception {
        return post(path).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsBytes(body));
    }
}
