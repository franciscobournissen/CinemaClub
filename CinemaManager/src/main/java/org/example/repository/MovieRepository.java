package org.example.repository;

import org.example.model.Movie;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface MovieRepository extends JpaRepository<Movie, Long> {
    /** Longest movie in the catalog (0 if empty); bounds the overlap-candidate window. */
    @Query("select coalesce(max(m.lengthMin), 0) from Movie m")
    int findMaxLengthMin();
}