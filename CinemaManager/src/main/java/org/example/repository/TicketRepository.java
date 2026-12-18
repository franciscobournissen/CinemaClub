package org.example.repository;

import org.example.model.Ticket;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TicketRepository extends JpaRepository<Ticket, Long> {
    boolean existsByFunctionIdAndRowNumberAndColNumber(Long functionId, int rowNumber, int colNumber);

    @Query("SELECT new org.example.dto.SeatDTO(t.rowNumber, t.colNumber) FROM Ticket t " +
            "WHERE t.function.id = :functionId ORDER BY t.rowNumber, t.colNumber")
    List<org.example.dto.SeatDTO> findOccupiedSeats(@Param("functionId") Long functionId);

    @Query("SELECT DISTINCT new org.example.dto.SeatDTO(t.rowNumber, t.colNumber) FROM Ticket t "
            + "WHERE t.function.room.id = :roomId AND t.function.startTime > :now")
    List<org.example.dto.SeatDTO> findSoldSeatsForFutureFunctions(@Param("roomId") Long roomId,
                                                                   @Param("now") java.time.LocalDateTime now);

    List<Ticket> findByUserId(Long userId);

    long countByFunctionRoomId(Long roomId);

    @Query("SELECT MAX(t.rowNumber) FROM Ticket t WHERE t.function.room.id = :roomId")
    Integer findMaxSoldRow(@Param("roomId") Long roomId);

    @Query("SELECT MAX(t.colNumber) FROM Ticket t WHERE t.function.room.id = :roomId")
    Integer findMaxSoldCol(@Param("roomId") Long roomId);

    long countByFunctionId(Long functionId);

    @Query("SELECT COALESCE(SUM(COALESCE(t.pricePaid, t.function.price)), 0) FROM Ticket t")
    long sumRevenue();

    // Ingreso = precio pagado (snapshot) de cada ticket, con fallback al precio de la función si es NULL (misma definición que sumRevenue).
    @Query("SELECT new org.example.dto.MovieSalesDTO(m.id, m.title, COUNT(t), COALESCE(SUM(COALESCE(t.pricePaid, f.price)), 0)) "
            + "FROM Ticket t JOIN t.function f JOIN f.movie m GROUP BY m.id, m.title")
    List<org.example.dto.MovieSalesDTO> findMovieSales();

    @Query("SELECT new org.example.dto.DailySalesDTO(cast(t.purchaseDate as LocalDate), COUNT(t), COALESCE(SUM(COALESCE(t.pricePaid, t.function.price)), 0)) "
            + "FROM Ticket t WHERE t.purchaseDate >= :from GROUP BY cast(t.purchaseDate as LocalDate)")
    List<org.example.dto.DailySalesDTO> findDailySalesSince(@Param("from") java.time.LocalDateTime from);

    @Query("SELECT new org.example.dto.FunctionTicketCount(t.function.id, COUNT(t)) "
            + "FROM Ticket t WHERE t.function.id IN :ids GROUP BY t.function.id")
    List<org.example.dto.FunctionTicketCount> countByFunctionIds(@Param("ids") java.util.Collection<Long> ids);

    /** Hard-deletes the tickets of one function; returns how many rows were removed. */
    @Modifying(flushAutomatically = true)
    @Query("delete from Ticket t where t.function.id = :functionId")
    int deleteByFunctionId(@Param("functionId") Long functionId);

    /** Hard-deletes the tickets of every function of a movie; returns how many rows were removed. */
    @Modifying(flushAutomatically = true)
    @Query("delete from Ticket t where t.function.id in (select f.id from CinemaFunction f where f.movie.id = :movieId)")
    int deleteByMovieId(@Param("movieId") Long movieId);

    /** Hard-deletes the tickets of every function of a room; returns how many rows were removed. */
    @Modifying(flushAutomatically = true)
    @Query("delete from Ticket t where t.function.id in (select f.id from CinemaFunction f where f.room.id = :roomId)")
    int deleteByRoomId(@Param("roomId") Long roomId);

    /** Tickets of all functions of a room, and those of functions starting after {@code now}, in one query. */
    @Query("select new org.example.dto.TotalAndUpcoming(count(t), "
            + "coalesce(sum(case when f.startTime > :now then 1L else 0L end), 0L)) "
            + "from Ticket t join t.function f where f.room.id = :roomId")
    org.example.dto.TotalAndUpcoming countTicketsByRoomId(@Param("roomId") Long roomId,
                                                          @Param("now") java.time.LocalDateTime now);

    /** Tickets of all functions of a movie, and those of functions starting after {@code now}, in one query. */
    @Query("select new org.example.dto.TotalAndUpcoming(count(t), "
            + "coalesce(sum(case when f.startTime > :now then 1L else 0L end), 0L)) "
            + "from Ticket t join t.function f where f.movie.id = :movieId")
    org.example.dto.TotalAndUpcoming countTicketsByMovieId(@Param("movieId") Long movieId,
                                                           @Param("now") java.time.LocalDateTime now);
}
