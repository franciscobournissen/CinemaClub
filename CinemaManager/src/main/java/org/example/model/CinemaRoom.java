package org.example.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "cinema_rooms")
public class CinemaRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(name = "total_rows", nullable = false)
    private int totalRows;

    @Column(name = "total_cols", nullable = false)
    private int totalCols;

    // null = "no especificado" (solo ocurre en el cuerpo de una solicitud); las entidades cargadas siempre lo tienen.
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "room_disabled_seats",
            joinColumns = @JoinColumn(name = "room_id"),
            uniqueConstraints = @UniqueConstraint(name = "unique_disabled_seat_per_room",
                    columnNames = {"room_id", "row_number", "col_number"}))
    private Set<SeatPosition> disabledSeats;

    public CinemaRoom() {
    }

    public CinemaRoom(String name, int totalRows, int totalCols) {
        this.name = name;
        this.totalRows = totalRows;
        this.totalCols = totalCols;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public int getTotalRows() { return totalRows; }
    public void setTotalRows(int totalRows) { this.totalRows = totalRows; }

    public int getTotalCols() { return totalCols; }
    public void setTotalCols(int totalCols) { this.totalCols = totalCols; }

    /** Siempre un conjunto (vacío si no hay butacas inhabilitadas). */
    public Set<SeatPosition> getDisabledSeats() {
        return disabledSeats == null ? Collections.emptySet() : disabledSeats;
    }

    /** Usado al deserializar: conserva null cuando el campo no vino en el cuerpo. */
    public void setDisabledSeats(Set<SeatPosition> disabledSeats) { this.disabledSeats = disabledSeats; }

    @JsonIgnore
    public boolean isDisabledSeatsSpecified() { return disabledSeats != null; }

    /** Reemplaza el contenido conservando la colección gestionada por JPA. */
    public void replaceDisabledSeats(Set<SeatPosition> seats) {
        Set<SeatPosition> copy = new HashSet<>(seats);
        if (disabledSeats == null) {
            disabledSeats = new HashSet<>();
        }
        disabledSeats.clear();
        disabledSeats.addAll(copy);
    }

    public boolean isSeatDisabled(int row, int col) {
        return getDisabledSeats().contains(new SeatPosition(row, col));
    }

    @JsonIgnore
    public int getCapacity() {
        return totalRows * totalCols - getDisabledSeats().size();
    }
}
