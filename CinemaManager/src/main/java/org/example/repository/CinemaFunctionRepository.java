package org.example.repository;

import org.example.model.CinemaFunction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface CinemaFunctionRepository extends JpaRepository<CinemaFunction, Long> {
    long countByRoomId(Long roomId);
    long countByMovieId(Long movieId);

    /**
     * Functions of a room that could overlap a candidate interval ending at {@code newEnd}, with the movie
     * fetched in the same query. Overlap needs existingStart < newEnd and
     * existingStart + length + buffer > newStart, so existingStart > newStart - (maxLength + buffer)
     * = {@code earliestStart}. This is a superset of the real conflicts; the caller still does the exact check.
     */
    @Query("select f from CinemaFunction f join fetch f.movie "
            + "where f.room.id = :roomId and f.startTime < :newEnd and f.startTime > :earliestStart "
            + "order by f.startTime")
    List<CinemaFunction> findOverlapCandidates(@Param("roomId") Long roomId,
                                               @Param("earliestStart") LocalDateTime earliestStart,
                                               @Param("newEnd") LocalDateTime newEnd);

    /** Next 8 functions after {@code now}, with movie and room fetched in the same query. */
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"movie", "room"})
    List<CinemaFunction> findTop8ByStartTimeAfterOrderByStartTimeAsc(LocalDateTime now);
}
