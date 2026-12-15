package org.example.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "tickets", uniqueConstraints = @UniqueConstraint(
        name = "unique_seat_per_function",
        columnNames = {"function_id", "row_number", "col_number"}))
public class Ticket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne
    @JoinColumn(name = "function_id", nullable = false)
    private CinemaFunction function;

    @Column(name = "row_number", nullable = false)
    private int rowNumber;

    @Column(name = "col_number", nullable = false)
    private int colNumber;

    @Column(name = "purchase_date")
    private LocalDateTime purchaseDate = LocalDateTime.now(); // Fecha automática

    public Ticket() {
    }

    public Ticket(User user, CinemaFunction function, int rowNumber, int colNumber) {
        this.user = user;
        this.function = function;
        this.rowNumber = rowNumber;
        this.colNumber = colNumber;
    }

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public CinemaFunction getFunction() { return function; }
    public void setFunction(CinemaFunction function) { this.function = function; }

    public int getRowNumber() { return rowNumber; }
    public void setRowNumber(int rowNumber) { this.rowNumber = rowNumber; }

    public int getColNumber() { return colNumber; }
    public void setColNumber(int colNumber) { this.colNumber = colNumber; }

    public LocalDateTime getPurchaseDate() { return purchaseDate; }
    public void setPurchaseDate(LocalDateTime purchaseDate) { this.purchaseDate = purchaseDate; }
}