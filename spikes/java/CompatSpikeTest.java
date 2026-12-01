package com.nexus.backend.spike;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.backend.security.JwtUtil;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Spike: copy into a scratch copy of backend/ and run with -Dspikes.dir and -Dspikes.db. */
class CompatSpikeTest {

    private static JwtUtil jwt(String secret) {
        JwtUtil util = new JwtUtil();
        ReflectionTestUtils.setField(util, "secret", secret);
        ReflectionTestUtils.setField(util, "expiration", 600_000L);
        ReflectionTestUtils.setField(util, "refreshExpiration", 600_000L);
        return util;
    }

    @Test
    void javaAndNodeAgree() throws Exception {
        String spikes = System.getProperty("spikes.dir");
        String db = System.getProperty("spikes.db");
        Flyway.configure().dataSource("jdbc:" + db.replace("probe@", ""), "probe", "unused")
            .locations("classpath:db/migration").load().migrate();

        JsonMapper json = JsonMapper.builder().build();
        BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();
        String password = "Spike-Password-é-42";
        List<String> secrets = List.of("a".repeat(32), "b".repeat(48), "c".repeat(64));
        List<String> times = List.of("2026-10-18 00:00:00", "2026-10-18 22:47:23.1",
            "2026-10-18 22:47:23.12345", "2026-10-18 22:47:23.123456");

        Path work = Files.createTempDirectory("spike");
        Files.writeString(work.resolve("java.json"), json.writeValueAsString(Map.of(
            "tokens", secrets.stream().map(s -> Map.of("secret", s,
                "token", jwt(s).generateToken("ada@nexus.test", 3))).toList(),
            "password", password,
            "hash", bcrypt.encode(password),
            "timestamps", Map.of("input", times, "json", times.stream()
                .map(t -> json.valueToTree(LocalDateTime.parse(t.replace(' ', 'T'))).asString()).toList()))));

        Process node0 = new ProcessBuilder("node", "compat.mjs", work.toString(), db,
            Path.of("src/main/resources/db/migration").toAbsolutePath().toString())
            .directory(Path.of(spikes).toFile()).redirectErrorStream(true).start();
        // Printed through Java: Surefire swallows output a child writes directly.
        System.out.println(new String(node0.getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        assertThat(node0.waitFor()).isZero();

        JsonNode node = json.readTree(Files.readString(work.resolve("node.json")));
        for (JsonNode entry : node.get("tokens")) {
            JwtUtil util = jwt(entry.get("secret").asString());
            assertThat(util.validateToken(entry.get("token").asString(), "ada@nexus.test", 3)).isTrue();
        }
        assertThat(bcrypt.matches(password, node.get("hash").asString())).isTrue();
        System.out.println("SPIKE node->java ok: " + secrets.size() + " tokens and bcrypt "
            + node.get("hash").asString().substring(0, 7));
    }
}
