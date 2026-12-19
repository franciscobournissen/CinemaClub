package org.example.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * TMDB-backed {@link PosterFinder}. Never throws and never logs the API key or the request URL
 * (exception messages can embed the URL, so only the exception class / HTTP status is logged).
 */
@Service
public class TmdbPosterFinder implements PosterFinder {

    private static final Logger log = LoggerFactory.getLogger(TmdbPosterFinder.class);
    private static final Pattern POSTER_PATH = Pattern.compile("^/[A-Za-z0-9_.-]+\\.(jpg|jpeg|png)$");
    private static final int MAX_TITLE_LENGTH = 200;

    private final RestClient client;
    private final String apiKey;
    private final String baseUrl;
    private final String imageBaseUrl;
    private final String language;
    private final AtomicBoolean disabledLogged = new AtomicBoolean();

    @Autowired
    public TmdbPosterFinder(RestClient.Builder builder,
                            @Value("${app.tmdb.api-key:}") String apiKey,
                            @Value("${app.tmdb.base-url:https://api.themoviedb.org/3}") String baseUrl,
                            @Value("${app.tmdb.image-base-url:https://image.tmdb.org/t/p/w342}") String imageBaseUrl,
                            @Value("${app.tmdb.language:es-AR}") String language,
                            @Value("${app.tmdb.timeout-millis:3000}") int timeoutMillis) {
        this(builder.requestFactory(noRedirectFactory(timeoutMillis)).build(), apiKey, baseUrl, imageBaseUrl, language);
    }

    /** For tests: a prebuilt client (e.g. bound to MockRestServiceServer). */
    TmdbPosterFinder(RestClient client, String apiKey, String baseUrl, String imageBaseUrl, String language) {
        this.client = client;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = stripTrailingSlash(baseUrl);
        this.imageBaseUrl = stripTrailingSlash(imageBaseUrl);
        this.language = language;
    }

    private static String stripTrailingSlash(String s) {
        return s != null && s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
    }

    /** Connect/read timeouts and no redirect following (a redirect could leave the TMDB host). */
    private static SimpleClientHttpRequestFactory noRedirectFactory(int timeoutMillis) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String httpMethod) throws IOException {
                super.prepareConnection(connection, httpMethod);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(timeoutMillis);
        factory.setReadTimeout(timeoutMillis);
        return factory;
    }

    @Override
    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    @Override
    public Optional<String> findPosterUrl(String title) {
        if (!isConfigured()) {
            if (disabledLogged.compareAndSet(false, true)) {
                log.info("Posters de TMDB desactivados: no hay clave configurada (app.tmdb.api-key).");
            }
            return Optional.empty();
        }
        if (title == null || title.isBlank() || title.length() > MAX_TITLE_LENGTH) {
            return Optional.empty();
        }
        try {
            JsonNode body = client.get()
                    .uri(baseUrl + "/search/movie?query={q}&language={l}&include_adult=false&api_key={k}",
                            title.trim(), language, apiKey)
                    .retrieve()
                    .body(JsonNode.class);
            return extractPosterUrl(body, title);
        } catch (RestClientResponseException e) {
            log.warn("TMDB respondió con estado {} al buscar un poster.", e.getStatusCode().value());
        } catch (RuntimeException e) {
            // Message intentionally omitted: it may contain the request URL with the API key.
            log.warn("No se pudo consultar TMDB ({}).", e.getClass().getSimpleName());
        }
        return Optional.empty();
    }

    /** Only the best-ranked results are worth looking at; later ones are noise for a title search. */
    private static final int MAX_CANDIDATES = 5;

    /**
     * Picks the poster of the best candidate among the first results that have one: a result whose title (or
     * original title) equals the searched title wins; otherwise the most popular one (the first on ties). Text
     * relevance alone is unreliable: TMDB localizes titles, so e.g. "El Conjuro" matches an obscure film by text while
     * the film people mean is listed as "Expediente Warren". The chosen path is validated strictly or rejected.
     */
    private Optional<String> extractPosterUrl(JsonNode body, String searched) {
        if (body == null || !body.path("results").isArray()) {
            return Optional.empty();
        }
        String wanted = normalizeTitle(searched);
        JsonNode best = null;
        boolean bestIsExact = false;
        int seen = 0;
        for (JsonNode result : body.get("results")) {
            if (seen++ >= MAX_CANDIDATES) {
                break;
            }
            JsonNode path = result.path("poster_path");
            if (path.isNull() || path.isMissingNode()) {
                continue;
            }
            boolean exact = !wanted.isEmpty()
                    && (wanted.equals(normalizeTitle(result.path("title").asText("")))
                    || wanted.equals(normalizeTitle(result.path("original_title").asText(""))));
            if (best == null
                    || (exact && !bestIsExact)
                    || (exact == bestIsExact && !bestIsExact
                    && result.path("popularity").asDouble(0) > best.path("popularity").asDouble(0))) {
                best = result;
                bestIsExact = exact;
            }
        }
        if (best == null) {
            return Optional.empty();
        }
        JsonNode path = best.path("poster_path");
        if (path.isTextual() && POSTER_PATH.matcher(path.asText()).matches()) {
            return Optional.of(imageBaseUrl + path.asText());
        }
        return Optional.empty();
    }

    /** Lower case, accents removed and whitespace collapsed, so "Del Revés  2" equals "del reves 2". */
    private static String normalizeTitle(String title) {
        if (title == null) {
            return "";
        }
        String decomposed = java.text.Normalizer.normalize(title, java.text.Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT).trim().replaceAll("\\s+", " ");
    }
}
