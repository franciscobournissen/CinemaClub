package org.example.repository;

import org.example.model.CinemaFunction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CinemaFunctionRepository extends JpaRepository<CinemaFunction, Long> {
    long countByRoomId(Long roomId);
    long countByMovieId(Long movieId);
}