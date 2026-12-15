package org.example.model;

import jakarta.persistence.*;

@Entity
@Table(name = "movies")
public class Movie {

    @Id // 3. Soy la Primary Key
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "length_min", nullable = false)
    private int lengthMin;

    private String genre;
    private String classification;

    public Movie() {
    }

    public Movie(String title, int lengthMin, String genre, String classification) {
        this.title = title;
        this.lengthMin = lengthMin;
        this.genre = genre;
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

    public String getGenre() { return genre; }
    public void setGenre(String genre) { this.genre = genre; }

    public String getClassification() { return classification; }
    public void setClassification(String classification) { this.classification = classification; }

    @Override
    public String toString() {
        return "Movie [id=" + id + ", title=" + title + "]";
    }
}