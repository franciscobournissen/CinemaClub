package org.example.service;

import java.util.Optional;

/** Finds a movie poster image URL by title. Implementations must never throw. */
public interface PosterFinder {

    /** @return the poster URL, or empty when there is none, the title is unusable or the lookup failed. */
    Optional<String> findPosterUrl(String title);

    /** @return false when the feature is disabled (e.g. no API key), so callers can skip the lookup. */
    boolean isConfigured();
}
