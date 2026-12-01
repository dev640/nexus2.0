package com.nexus.backend.service.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.nexus.backend.config.PushProperties;
import com.nexus.backend.domain.push.PushSubscription;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.repository.PushSubscriptionRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * A push reaches only devices of the recipient, in the recipient's company.
 *
 * <p>The repository query is company-scoped, but the sender re-checks every row
 * before dialling it. These tests hand the sender rows a wrong query would
 * return and count what actually arrives at a local stand-in push service.
 */
class PushTenantScopingTest {

    private static final long USER = 7L;
    private static final long COMPANY = 1L;

    private final PushSubscriptionRepository repository = mock(PushSubscriptionRepository.class);
    private final List<String> hits = new CopyOnWriteArrayList<>();
    private HttpServer pushService;
    private WebPushSender sender;
    private String p256dh;

    @BeforeEach
    void setUp() throws Exception {
        pushService = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        pushService.createContext("/", exchange -> {
            hits.add(exchange.getRequestURI().getPath());
            exchange.getRequestBody().readAllBytes();
            exchange.sendResponseHeaders(201, -1);
            exchange.close();
        });
        pushService.start();

        KeyPair vapid = generateKeyPair();
        PushProperties properties = new PushProperties();
        properties.setPublicKey(publicKey(vapid));
        properties.setPrivateKey(base64Url(fixed(((ECPrivateKey) vapid.getPrivate()).getS())));
        properties.setSubject("mailto:ops@nexus.test");
        properties.setTtlHours(24);
        sender = new WebPushSender(properties, repository);
        p256dh = publicKey(generateKeyPair());
    }

    @AfterEach
    void tearDown() {
        sender.shutdown();
        pushService.stop(0);
    }

    @Test
    void sendsOnlyToTheRecipientsDevicesInTheRecipientsCompany() {
        when(repository.findByUserIdAndCompanyId(USER, COMPANY)).thenReturn(List.of(
            device("/mine", USER, COMPANY),
            device("/other-company", USER, 2L),
            device("/no-company", USER, null),
            device("/other-user", 8L, COMPANY)));

        assertThat(sender.sendToUser(USER, COMPANY, Map.of("body", "hello"))).isEqualTo(1);

        assertThat(hits).containsExactly("/mine");
        assertThat(sender.lastAttempt(USER).attempted()).isEqualTo(1);
        verify(repository).findByUserIdAndCompanyId(USER, COMPANY);
        verifyNoMoreInteractions(repository);
    }

    @Test
    void sendsNothingWhenEveryRowBelongsToAnotherCompany() {
        when(repository.findByUserIdAndCompanyId(USER, COMPANY))
            .thenReturn(List.of(device("/other-company", USER, 2L)));

        assertThat(sender.sendToUser(USER, COMPANY, Map.of("body", "hello"))).isZero();

        assertThat(hits).isEmpty();
        assertThat(sender.lastAttempt(USER)).isNull();
    }

    /** No company means nobody to send to, never everybody. */
    @Test
    void sendsNothingWithoutACompany() {
        assertThat(sender.sendToUser(USER, null, Map.of("body", "hello"))).isZero();
        sender.sendToUserInBackground(USER, null, Map.of("body", "hello"));

        assertThat(hits).isEmpty();
        verifyNoInteractions(repository);
    }

    private PushSubscription device(String path, long userId, Long companyId) {
        User user = new User("User", "user" + userId + "@nexus.test", "x", UserRole.MEMBER);
        user.setId(userId);
        PushSubscription device = new PushSubscription();
        device.setEndpoint("http://127.0.0.1:" + pushService.getAddress().getPort() + path);
        device.setP256dh(p256dh);
        device.setAuth(base64Url(new byte[16]));
        device.setUser(user);
        device.setCompanyId(companyId);
        return device;
    }

    private static KeyPair generateKeyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }

    /** The 65-byte uncompressed point Web Push keys travel as. */
    private static String publicKey(KeyPair pair) {
        ECPublicKey key = (ECPublicKey) pair.getPublic();
        byte[] point = new byte[65];
        point[0] = 0x04;
        System.arraycopy(fixed(key.getW().getAffineX()), 0, point, 1, 32);
        System.arraycopy(fixed(key.getW().getAffineY()), 0, point, 33, 32);
        return base64Url(point);
    }

    /** Big-endian, exactly 32 bytes. */
    private static byte[] fixed(BigInteger value) {
        byte[] bytes = value.toByteArray();
        byte[] out = new byte[32];
        byte[] tail = Arrays.copyOfRange(bytes, Math.max(0, bytes.length - 32), bytes.length);
        System.arraycopy(tail, 0, out, 32 - tail.length, tail.length);
        return out;
    }

    private static String base64Url(byte[] value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }
}
