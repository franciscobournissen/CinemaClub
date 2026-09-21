package org.example.repository;

import org.example.model.Ticket;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TicketRepository extends JpaRepository<Ticket, Long> {
    boolean existsByFunctionIdAndRowNumberAndColNumber(Long functionId, int rowNumber, int colNumber);

    List<Ticket> findByUserId(Long userId);

    long countByFunctionRoomId(Long roomId);

    @Query("SELECT COALESCE(SUM(t.function.price), 0) FROM Ticket t")
    long sumRevenue();
}