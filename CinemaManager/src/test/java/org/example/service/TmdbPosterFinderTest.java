package org.example.service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class TmdbPosterFinderTest {

    static final String KEY = "SECRETKEY123";
    static final String BASE = "https://api.test/3";
    static final String IMG = "https://img.test/t/p/w342";

    RestClient.Builder builder;
    MockRestServiceServer server;
    ListAppender<ILoggingEvent> logs;
    Logger logger;

    @BeforeEach
    void setUp() {
        builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        logger = (Logger) LoggerFactory.getLogger(TmdbPosterFinder.class);
        logs = new ListAppender<>();
        logs.start();
        logger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(logs);
    }

    TmdbPosterFinder finder(String key) {
        return new TmdbPosterFinder(builder.build(), key, BASE, IMG, "es-AR");
    }

    static String json(String body) {
        return body;
    }

    @Test
    void hitBuildsUrlFromImageBaseAndSendsExpectedParams() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE + "/search/movie?")))
                .andExpect(queryParam("query", "Matrix"))
                .andExpect(queryParam("language", "es-AR"))
                .andExpect(queryParam("include_adult", "false"))
                .andExpect(queryParam("api_key", KEY))
                .andRespond(withSuccess("{\"results\":[{\"poster_path\":\"/abc123.jpg\"}]}", MediaType.APPLICATION_JSON));
        Optional<String> r = finder(KEY).findPosterUrl("Matrix");
        assertEquals(Optional.of(IMG + "/abc123.jpg"), r);
        assertTrue(r.get().startsWith(IMG));
        server.verify();
    }

    @Test
    void firstResultWithoutPosterIsSkippedForTheNextWithPoster() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":[{\"poster_path\":null},{\"title\":\"x\"},{\"poster_path\":\"/second.png\"},{\"poster_path\":\"/third.png\"}]}",
                        MediaType.APPLICATION_JSON));
        assertEquals(Optional.of(IMG + "/second.png"), finder(KEY).findPosterUrl("X"));
    }

    @Test
    void exactTitleMatchBeatsMorePopularResults() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":["
                        + "{\"title\":\"Dune: Parte dos\",\"popularity\":90.0,\"poster_path\":\"/two.jpg\"},"
                        + "{\"title\":\"DUNE\",\"popularity\":5.0,\"poster_path\":\"/one.jpg\"}]}", MediaType.APPLICATION_JSON));
        assertEquals(Optional.of(IMG + "/one.jpg"), finder(KEY).findPosterUrl("Dune"));
    }

    @Test
    void exactMatchIgnoresCaseAccentsAndAlsoChecksTheOriginalTitle() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":["
                        + "{\"title\":\"Otra\",\"popularity\":50.0,\"poster_path\":\"/other.jpg\"},"
                        + "{\"title\":\"Del revés 2\",\"original_title\":\"Inside Out 2\",\"popularity\":1.0,\"poster_path\":\"/io2.jpg\"}]}", MediaType.APPLICATION_JSON));
        assertEquals(Optional.of(IMG + "/io2.jpg"), finder(KEY).findPosterUrl("  inside OUT 2 "));
    }

    @Test
    void withoutExactMatchTheMostPopularOfTheFirstFiveWins() {
        // Real case: TMDB (es-AR) calls The Conjuring "Expediente Warren"; the text match is an obscure 2023 film.
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":["
                        + "{\"title\":\"El Conjuro Siniestro\",\"popularity\":0.2,\"poster_path\":\"/obscure.jpg\"},"
                        + "{\"title\":\"Expediente Warren\",\"original_title\":\"The Conjuring\",\"popularity\":18.7,\"poster_path\":\"/warren.jpg\"},"
                        + "{\"title\":\"Expediente Warren: El último rito\",\"popularity\":12.4,\"poster_path\":\"/rites.jpg\"}]}", MediaType.APPLICATION_JSON));
        assertEquals(Optional.of(IMG + "/warren.jpg"), finder(KEY).findPosterUrl("El Conjuro"));
    }

    @Test
    void onlyTheFirstFiveResultsAreConsidered() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":["
                        + "{\"title\":\"A\",\"popularity\":1.0,\"poster_path\":\"/a.jpg\"},"
                        + "{\"title\":\"B\",\"popularity\":2.0,\"poster_path\":\"/b.jpg\"},"
                        + "{\"title\":\"C\",\"popularity\":3.0,\"poster_path\":\"/c.jpg\"},"
                        + "{\"title\":\"D\",\"popularity\":4.0,\"poster_path\":\"/d.jpg\"},"
                        + "{\"title\":\"E\",\"popularity\":5.0,\"poster_path\":\"/e.jpg\"},"
                        + "{\"title\":\"F\",\"popularity\":999.0,\"poster_path\":\"/f.jpg\"}]}", MediaType.APPLICATION_JSON));
        assertEquals(Optional.of(IMG + "/e.jpg"), finder(KEY).findPosterUrl("Zzz"));
    }

    @Test
    void noResultsIsEmpty() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":[]}", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
    }

    @Test
    void missingResultsFieldIsEmpty() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
    }

    @Test
    void nullPosterPathEverywhereIsEmpty() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":[{\"poster_path\":null},{\"poster_path\":null}]}", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
    }

    @Test
    void badPosterPathsAreRejected() {
        for (String bad : new String[]{"//evil.com/x.jpg", "/a/b.jpg", "http://evil.com/x.jpg", "/x.gif",
                "/x.jpg?q=1", "x.jpg", "/..%2Fx.jpg", "/x y.jpg", "/x.jpg#f", ""}) {
            server.reset();
            server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                    .andRespond(withSuccess("{\"results\":[{\"poster_path\":\"" + bad + "\"}]}", MediaType.APPLICATION_JSON));
            assertTrue(finder(KEY).findPosterUrl("X").isEmpty(), "should reject: " + bad);
        }
    }

    @Test
    void httpErrorsAreEmptyWithWarnAndNoKeyInLogs() {
        for (HttpStatus s : new HttpStatus[]{HttpStatus.UNAUTHORIZED, HttpStatus.TOO_MANY_REQUESTS,
                HttpStatus.INTERNAL_SERVER_ERROR}) {
            server.reset();
            server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE))).andRespond(withStatus(s));
            assertTrue(finder(KEY).findPosterUrl("X").isEmpty(), s.toString());
        }
        assertEquals(3, logs.list.stream().filter(e -> e.getLevel() == Level.WARN).count());
        assertNoKeyInLogs();
    }

    @Test
    void ioExceptionAndTimeoutAreEmptyWithoutKeyInLogs() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withException(new IOException("boom " + KEY)));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
        server.reset();
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withException(new SocketTimeoutException("Read timed out")));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
        assertEquals(2, logs.list.stream().filter(e -> e.getLevel() == Level.WARN).count());
        assertNoKeyInLogs();
    }

    @Test
    void malformedJsonIsEmpty() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{not json", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
        assertTrue(logs.list.stream().anyMatch(e -> e.getLevel() == Level.WARN));
        assertNoKeyInLogs();
    }

    @Test
    void wrongShapeJsonIsEmpty() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":\"nope\"}", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("X").isEmpty());
    }

    @Test
    void blankKeyMakesNoHttpCallAndLogsInfoOnlyOnce() {
        for (String key : new String[]{"", "   ", null}) {
            TmdbPosterFinder f = finder(key);
            assertFalse(f.isConfigured());
            assertTrue(f.findPosterUrl("Matrix").isEmpty());
            assertTrue(f.findPosterUrl("Matrix").isEmpty());
        }
        server.verify(); // no expectations registered and no request made (a request would have thrown)
        assertEquals(3, logs.list.stream().filter(e -> e.getLevel() == Level.INFO).count());
        TmdbPosterFinder f = finder("");
        f.findPosterUrl("a");
        f.findPosterUrl("b");
        assertEquals(4, logs.list.stream().filter(e -> e.getLevel() == Level.INFO).count());
    }

    @Test
    void configuredWhenKeyPresent() {
        assertTrue(finder(KEY).isConfigured());
    }

    @Test
    void blankNullOrVeryLongTitleMakesNoHttpCall() {
        TmdbPosterFinder f = finder(KEY);
        assertTrue(f.findPosterUrl(null).isEmpty());
        assertTrue(f.findPosterUrl("   ").isEmpty());
        assertTrue(f.findPosterUrl("a".repeat(201)).isEmpty());
        server.verify();
    }

    @Test
    void titleOf200CharsIsAllowed() {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE)))
                .andRespond(withSuccess("{\"results\":[{\"poster_path\":\"/ok.jpg\"}]}", MediaType.APPLICATION_JSON));
        assertTrue(finder(KEY).findPosterUrl("a".repeat(200)).isPresent());
    }

    @Test
    void queryIsUrlEncoded() {
        String title = "Amélie & the \"Fast\" #1 it's";
        server.expect(request -> {
            URI uri = request.getURI();
            String raw = uri.getRawQuery();
            assertTrue(raw.contains("%26"), raw);
            assertTrue(raw.contains("%23"), raw);
            assertTrue(raw.contains("%22"), raw);
            assertTrue(raw.contains("%C3%A9"), raw);
            assertFalse(raw.contains(" "), raw);
            assertNull(uri.getFragment());
            assertEquals(4, raw.split("&").length, raw);
            assertEquals(title, UriComponentsBuilder.fromUri(uri).build().getQueryParams()
                    .toSingleValueMap().entrySet().stream().filter(e -> e.getKey().equals("query"))
                    .map(e -> java.net.URLDecoder.decode(e.getValue(), java.nio.charset.StandardCharsets.UTF_8))
                    .findFirst().orElseThrow());
        }).andRespond(withSuccess("{\"results\":[]}", MediaType.APPLICATION_JSON));
        finder(KEY).findPosterUrl(title);
        server.verify();
    }

    @Test
    void connectionRefusedIsEmpty() {
        TmdbPosterFinder f = new TmdbPosterFinder(RestClient.builder(), KEY, "http://127.0.0.1:1", IMG, "es-AR", 200);
        assertTrue(f.findPosterUrl("X").isEmpty());
    }

    @Test
    void redirectsToOtherHostsAreNotFollowed() throws Exception {
        java.util.concurrent.atomic.AtomicInteger targetHits = new java.util.concurrent.atomic.AtomicInteger();
        com.sun.net.httpserver.HttpServer target = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        target.createContext("/", ex -> {
            targetHits.incrementAndGet();
            byte[] b = "{\"results\":[{\"poster_path\":\"/leak.jpg\"}]}".getBytes();
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, b.length);
            ex.getResponseBody().write(b);
            ex.close();
        });
        com.sun.net.httpserver.HttpServer redirector = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        redirector.createContext("/", ex -> {
            ex.getResponseHeaders().add("Location", "http://127.0.0.1:" + target.getAddress().getPort() + "/other");
            ex.sendResponseHeaders(302, -1);
            ex.close();
        });
        target.start();
        redirector.start();
        try {
            TmdbPosterFinder f = new TmdbPosterFinder(RestClient.builder(), KEY,
                    "http://127.0.0.1:" + redirector.getAddress().getPort(), IMG, "es-AR", 2000);
            assertTrue(f.findPosterUrl("X").isEmpty());
            assertEquals(0, targetHits.get());
        } finally {
            target.stop(0);
            redirector.stop(0);
        }
    }

    private void assertNoKeyInLogs() {
        for (ILoggingEvent e : logs.list) {
            assertFalse(e.getFormattedMessage().contains(KEY), e.getFormattedMessage());
            assertFalse(e.getFormattedMessage().contains("api_key"), e.getFormattedMessage());
            assertNull(e.getThrowableProxy(), "no throwable (its message could carry the URL)");
        }
    }
}
