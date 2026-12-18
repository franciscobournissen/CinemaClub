package org.example.repository;

import org.example.model.CinemaFunction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface CinemaFunctionRepository extends JpaRepository<CinemaFunction, Long> {
    long countByRoomId(Long roomId);
    long countByMovieId(Long movieId);

    /** Hard-deletes every function of a movie (its tickets must be deleted first); returns the row count. */
    @Modifying(flushAutomatically = true)
    @Query("delete from CinemaFunction f where f.movie.id = :movieId")
    int deleteByMovieId(@Param("movieId") Long movieId);

    /** Hard-deletes every function of a room (its tickets must be deleted first); returns the row count. */
    @Modifying(flushAutomatically = true)
    @Query("delete from CinemaFunction f where f.room.id = :roomId")
    int deleteByRoomId(@Param("roomId") Long roomId);

    /** Functions of a room, and those starting after {@code now}, in one query. */
    @Query("select new org.example.dto.TotalAndUpcoming(count(f), "
            + "coalesce(sum(case when f.startTime > :now then 1L else 0L end), 0L)) "
            + "from CinemaFunction f where f.room.id = :roomId")
    org.example.dto.TotalAndUpcoming countFunctionsByRoomId(@Param("roomId") Long roomId,
                                                            @Param("now") LocalDateTime now);

    /** Functions of a movie, and those starting after {@code now}, in one query. */
    @Query("select new org.example.dto.TotalAndUpcoming(count(f), "
            + "coalesce(sum(case when f.startTime > :now then 1L else 0L end), 0L)) "
            + "from CinemaFunction f where f.movie.id = :movieId")
    org.example.dto.TotalAndUpcoming countFunctionsByMovieId(@Param("movieId") Long movieId,
                                                             @Param("now") LocalDateTime now);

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

    /** Upcoming functions (start after {@code now}) of a movie, with movie and room fetched. */
    @Query("select f from CinemaFunction f join fetch f.movie join fetch f.room "
            + "where f.movie.id = :movieId and f.startTime > :now order by f.startTime")
    List<CinemaFunction> findUpcomingByMovieId(@Param("movieId") Long movieId, @Param("now") LocalDateTime now);

    /** Next 8 functions after {@code now}, with movie and room fetched in the same query. */
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"movie", "room"})
    List<CinemaFunction> findTop8ByStartTimeAfterOrderByStartTimeAsc(LocalDateTime now);
}
