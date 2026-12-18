package org.example.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.util.Objects;

/** Posición 1-based de una butaca dentro de una sala (misma convención que los tickets). */
@Embeddable
public class SeatPosition {

    @Column(name = "row_number", nullable = false)
    private int rowNumber;

    @Column(name = "col_number", nullable = false)
    private int colNumber;

    public SeatPosition() {
    }

    public SeatPosition(int rowNumber, int colNumber) {
        this.rowNumber = rowNumber;
        this.colNumber = colNumber;
    }

    public int getRowNumber() { return rowNumber; }
    public void setRowNumber(int rowNumber) { this.rowNumber = rowNumber; }

    public int getColNumber() { return colNumber; }
    public void setColNumber(int colNumber) { this.colNumber = colNumber; }

    @Override
    public boolean equals(Object o) {
        return o instanceof SeatPosition p && p.rowNumber == rowNumber && p.colNumber == colNumber;
    }

    @Override
    public int hashCode() {
        return Objects.hash(rowNumber, colNumber);
    }
}
