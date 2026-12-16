package org.example.repository;

import org.example.model.Ticket;
import org.springframework.data.jpa.repository.JpaRepository;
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

    List<Ticket> findByUserId(Long userId);

    long countByFunctionRoomId(Long roomId);

    @Query("SELECT MAX(t.rowNumber) FROM Ticket t WHERE t.function.room.id = :roomId")
    Integer findMaxSoldRow(@Param("roomId") Long roomId);

    @Query("SELECT MAX(t.colNumber) FROM Ticket t WHERE t.function.room.id = :roomId")
    Integer findMaxSoldCol(@Param("roomId") Long roomId);

    long countByFunctionId(Long functionId);

    @Query("SELECT COALESCE(SUM(t.function.price), 0) FROM Ticket t")
    long sumRevenue();
}