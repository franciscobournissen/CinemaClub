package org.example.repository;

import org.example.model.CinemaFunction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CinemaFunctionRepository extends JpaRepository<CinemaFunction, Long> {
    long countByRoomId(Long roomId);
    long countByMovieId(Long movieId);
    List<CinemaFunction> findByRoomId(Long roomId);
}