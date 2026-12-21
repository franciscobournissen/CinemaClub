package org.example.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Entity
@Table(name = "movies")
public class Movie {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "length_min", nullable = false)
    private int lengthMin;

    /** Genres in insertion order. null only while a request body had no "genres". */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "movie_genres", joinColumns = @JoinColumn(name = "movie_id"))
    @OrderColumn(name = "position")
    @Column(name = "genre", nullable = false, length = 50)
    private List<String> genres;

    /** Legacy movies.genre column: still mapped, but data.sql empties it; never exposed. */
    @JsonIgnore
    @Column(name = "genre")
    private String legacyGenre;

    /** "genre" value from the legacy JSON body (write-only, not persisted). */
    @Transient
    @JsonIgnore
    private String legacyGenreInput;

    private String classification;

    /** Poster image URL (TMDB). Serialized, but never accepted from request bodies. */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(name = "poster_url", length = 500)
    private String posterUrl;

    public Movie() {
    }

    public Movie(String title, int lengthMin, String genre, String classification) {
        this.title = title;
        this.lengthMin = lengthMin;
        this.genres = genre == null ? new ArrayList<>() : new ArrayList<>(List.of(genre));
        this.classification = classification;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public int getLengthMin() { return lengthMin; }
    public void setLengthMin(int lengthMin) { this.lengthMin = lengthMin; }

    /** Never null: empty when there are no genres. */
    public List<String> getGenres() { return genres == null ? Collections.emptyList() : genres; }
    public void setGenres(List<String> genres) { this.genres = genres; }

    /** Backward compatibility: legacy body {"genre":"X"}, used only when "genres" is absent. */
    @JsonSetter("genre")
    public void acceptLegacyGenre(String genre) { this.legacyGenreInput = genre; }

    /** @return true if the body included "genres" (even if empty). */
    public boolean hasGenresList() { return genres != null; }

    public String legacyGenreInput() { return legacyGenreInput; }

    public String getClassification() { return classification; }
    public void setClassification(String classification) { this.classification = classification; }

    public String getPosterUrl() { return posterUrl; }
    public void setPosterUrl(String posterUrl) { this.posterUrl = posterUrl; }

    @Override
    public String toString() {
        return "Movie [id=" + id + ", title=" + title + "]";
    }
}